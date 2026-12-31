import { expect, test, type Page } from '@playwright/test';
import { mockSession } from './mockSession';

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
  });
}

test('keeps the focus on the refresh button while the statistics reload', async ({ page }) => {
  await mockSession(page);
  await page.route('**/api/v1/list', route => route.fulfill({ json: FEEDS }));
  (await holdScores(page))();
  await page.goto('/scores');
  await expect(page.getByRole('link', { name: 'Example news' })).toBeVisible();
  const release = await holdScores(page);
  const refresh = page.getByRole('button', { name: 'Refresh' });
  await refresh.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toHaveText('Loading statistics…');
  await expect(refresh).toBeFocused();
  release();
  await expect(page.getByRole('link', { name: 'Example news' })).toBeVisible();
  await expect(refresh).toBeFocused();
});
