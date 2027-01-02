import { expect, test, type Page } from '@playwright/test';
import { mockItemWithPreview, mockNoItemChanges, mockTikTokLayout } from './mockReader';
import { mockSession } from './mockSession';

// Headless mode hides scrollbars, so the space reserved for them would look like a shift.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

const FEEDS = [{ id: 1, title: 'Example news', type: 'rss', url: 'https://example.com/feed.xml' }];

/** Holds the matching responses until the returned function is called. */
async function hold(page: Page, url: string, json: (requestUrl: string) => unknown) {
  let release = () => {};
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(url, async (route) => {
    await gate;
    await route.fulfill({ json: json(route.request().url()) });
  });
  return release;
}

const holdScores = (page: Page) => hold(page, '**/bff/recommendation-feed-scores?**', url => ({
  classificationVersion: 2,
  viewedThresholdMs: 20000,
  feeds: [{
    subjectId: new URL(url).searchParams.get('subjectId'),
    feedId: 1,
    itemCount: 2,
    category: 'keep_for_later',
    counts: { keep_for_later: 2, delete_immediately: 0, delete_after_viewing: 0 },
    probabilities: { keep_for_later: 1, delete_immediately: 0, delete_after_viewing: 0 },
  }],
}));

const boxes = (page: Page, selectors: string[]) => Promise.all(
  selectors.map(selector => page.locator(selector).first().boundingBox()),
);

const COMMENTS = Array.from({ length: 30 }, (_, index) => ({
  id: String(index), author: `Viewer ${index}`, username: `viewer${index}`, text: `Comment ${index}`,
  avatarUrl: null, publishedTime: '2 days ago', likeCount: '128',
}));

/** The panel keeps its box, and the first entry in it keeps its top left corner. */
const place = async (page: Page, panel: string, first: string) => {
  const [panelBox, firstBox] = await boxes(page, [panel, first]);
  return { panel: panelBox, x: firstBox?.x, y: firstBox?.y };
};

/** Nothing outside the placeholder scrolls, and the wheel does not move the placeholder either. */
async function expectNoScroll(page: Page, panel: string, clipped: string) {
  expect(await page.locator(panel).evaluate(({ scrollHeight, clientHeight, scrollWidth, clientWidth }) => (
    [scrollHeight - clientHeight, scrollWidth - clientWidth]
  ))).toEqual([0, 0]);
  await page.locator(clipped).hover({ position: { x: 20, y: 20 } });
  await page.mouse.wheel(0, 300);
  expect(await page.locator(clipped).evaluate(element => element.scrollTop)).toBe(0);
}

for (const width of [390, 1366]) {
  test.describe(`at ${width}px`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('keeps the feed page in place when the feed appears', async ({ page }) => {
      await mockSession(page);
      const release = await hold(page, '**/api/v1/list', () => FEEDS);
      await page.goto('/feed/1');
      await expect(page.getByRole('status')).toHaveText('Loading feed source');
      const blocks = ['.feed-details__card', '.feed-details__source', '.feed-details__actions', '.feed-details__card + *'];
      const placeholders = await boxes(page, blocks);
      release();
      await expect(page.getByRole('heading', { name: 'Example news' })).toBeVisible();
      expect(placeholders).not.toContain(null);
      expect(await boxes(page, blocks)).toEqual(placeholders);
    });

    test('keeps the statistics in place when they appear', async ({ page }) => {
      await mockSession(page);
      await page.route('**/api/v1/list', route => route.fulfill({ json: FEEDS }));
      const release = await holdScores(page);
      await page.goto('/scores');
      await expect(page.getByRole('status')).toHaveText('Loading statistics…');
      const blocks = ['.feed-scores__toolbar', '.feed-scores__refresh', '.feed-scores__summary', '.feed-scores__row'];
      const placeholders = await boxes(page, blocks);
      release();
      await expect(page.getByRole('link', { name: 'Example news' })).toBeVisible();
      expect(placeholders).not.toContain(null);
      expect(await boxes(page, blocks)).toEqual(placeholders);
    });

    for (const theater of [false, true]) {
      test(`keeps the YouTube comments in place when they appear${theater ? ' in theater mode' : ''}`, async ({ page }) => {
        await mockSession(page);
        await mockNoItemChanges(page);
        await page.route('**/api/v1/list', route => route.fulfill({ json: [] }));
        await page.route(/youtube(-nocookie)?\.com/, route => route.fulfill({ contentType: 'text/html', body: '' }));
        await page.route('https://i.ytimg.com/**', route => route.abort());
        await page.route('**/bff/youtube-timecodes**', route => route.fulfill({ json: { timecodes: [] } }));
        await mockItemWithPreview(page, { id: 1, feed_id: 1, link: 'https://www.youtube.com/watch?v=abc123xyz', title: 'Example video' }, {});
        const release = await hold(page, '**/bff/youtube-comments**', () => ({ comments: COMMENTS }));
        await page.goto('/reader');
        await page.getByRole('button', { name: 'Play video' }).click();
        if (!theater) await page.getByRole('button', { name: 'Exit theater mode' }).click();
        await page.getByRole('button', { name: 'Show YouTube comments' }).click();
        const panel = page.getByRole('complementary', { name: 'YouTube comments' });
        await expect(panel.getByRole('status')).toHaveText('Loading comments…');
        await expect(panel.getByRole('listitem')).toHaveCount(0);
        // The theater eases the panel in.
        await page.evaluate(() => Promise.all(document.getAnimations()
          .filter(animation => animation instanceof CSSTransition).map(animation => animation.finished)));
        await expectNoScroll(page, '.youtube-comments', '.youtube-comments__list');
        const placeholder = await place(page, '.youtube-comments', '.youtube-comments__comment');
        release();
        await expect(panel.getByText('Comment 0', { exact: true })).toBeVisible();
        expect(placeholder.x).toBeDefined();
        expect(await place(page, '.youtube-comments', '.youtube-comments__comment')).toEqual(placeholder);
      });
    }

    test('keeps the TikTok comments in place when they appear', async ({ page }) => {
      await mockSession(page);
      await mockNoItemChanges(page);
      await mockTikTokLayout(page);
      const release = await hold(page, '**/bff/tiktok-comments?**', () => ({
        comments: COMMENTS, description: null, creatorName: null, creatorAvatarUrl: null,
      }));
      await page.goto('/reader');
      await page.getByRole('button', { name: 'Show comments' }).click();
      const panel = page.locator('.tiktok-comments');
      await expect(panel.getByRole('status').filter({ hasText: 'Loading comments…' })).toHaveCount(1);
      await expect(panel.getByRole('listitem')).toHaveCount(0);
      await expectNoScroll(page, '.tiktok-comments', '.tiktok-comments__list');
      const placeholder = await place(page, '.tiktok-comments', '.tiktok-comments__comment');
      release();
      await expect(panel.getByText('Comment 0', { exact: true })).toBeVisible();
      expect(placeholder.x).toBeDefined();
      expect(await place(page, '.tiktok-comments', '.tiktok-comments__comment')).toEqual(placeholder);
    });

    test('keeps the article title in place when the article appears', async ({ page }) => {
      const url = 'https://example.com/story';
      await mockSession(page);
      await mockNoItemChanges(page);
      await page.route('**/api/v1/list', route => route.fulfill({ json: [] }));
      await mockItemWithPreview(page, { id: 1, feed_id: 1, link: url, title: 'Example story' }, { type: 'article' });
      const release = await hold(page, '**/bff/article?**', () => ({
        url, title: 'Example story', byline: 'Author', excerpt: null,
        blocks: Array.from({ length: 30 }, () => ({ type: 'paragraph', text: 'Article text. '.repeat(20) })),
      }));
      await page.goto('/reader');
      await page.getByRole('link', { name: 'Read article' }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog.getByRole('status')).toHaveText('Parsing article…');
      await expect(dialog.getByRole('heading')).toHaveCount(0);
      await expectNoScroll(page, '.article-reader__content', '.article-reader__content');
      const placeholder = await place(page, '.article-reader__content', '.article-reader__article h1');
      release();
      await expect(dialog.getByRole('heading', { name: 'Example story' })).toBeVisible();
      expect(placeholder.x).toBeDefined();
      expect(await place(page, '.article-reader__content', '.article-reader__article h1')).toEqual(placeholder);
    });
  });
}
