import { expect, test, type Page } from '@playwright/test';
import { measureBox, mockItemSnapshot, mockNoItemChanges, mockSolidImage } from './mockReader';
import { mockSession } from './mockSession';

const FEEDS = [{ id: 1, title: 'Example news', type: 'rss', url: 'https://example.com/feed.xml' }];
const STREAM = { id: 20, feed_id: 1, link: 'https://www.twitch.tv/some_channel', title: 'some_channel: Final', text: '' };
const SCORES = '**/bff/recommendation-feed-scores?**';

/** Distance from the navigation bar to the block, and from the block to the sides of the page. */
async function measure(page: Page, selector: string) {
  const block = page.locator(selector).first();
  await expect(block).toBeVisible();
  return block.evaluate((element) => {
    const { top, left, right } = element.getBoundingClientRect();
    return {
      top: Math.round(top - document.querySelector('nav')!.getBoundingClientRect().bottom),
      left: Math.round(left),
      right: Math.round(document.documentElement.clientWidth - right),
    };
  });
}

async function mockPages(page: Page) {
  await mockSession(page);
  await mockNoItemChanges(page);
  await mockItemSnapshot(page, [STREAM]);
  await page.route('**/api/v1/list', route => route.fulfill({ json: FEEDS }));
  await page.route('https://static-cdn.jtvnw.net/**', route => route.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="440" height="248"/>',
  }));
  await page.route(SCORES, route => route.fulfill({ json: {
    classificationVersion: 2,
    viewedThresholdMs: 20000,
    feeds: [{
      subjectId: new URL(route.request().url()).searchParams.get('subjectId'),
      feedId: 1,
      itemCount: 2,
      category: 'keep_for_later',
      counts: { keep_for_later: 2, delete_immediately: 0, delete_after_viewing: 0 },
      probabilities: { keep_for_later: 1, delete_immediately: 0, delete_after_viewing: 0 },
    }],
  } }));
}

for (const width of [390, 1366]) {
  test.describe(`at ${width}px`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('starts every page at the same height with the same phone side spacing', async ({ page }) => {
      await mockPages(page);
      for (const [path, block] of [
        ['/', '.feeds-header'],
        ['/scores', '.feed-scores__toolbar:has(.feed-search)'],
        ['/create', '.creator__modes'],
        ['/settings', '.settings-page__header'],
        ['/live', '.live-section:has(.live-event) .live-section__heading'],
      ]) {
        await page.goto(path);
        const spacing = await measure(page, block);
        expect(spacing.top, path).toBe(20);
        expect(spacing.left, path).toBe(spacing.right);
        if (width === 390) expect(spacing.left, path).toBe(12);
      }
    });

    test('shows a message alone on a page at the same height', async ({ page }) => {
      await mockPages(page);
      await mockItemSnapshot(page, []);
      await page.route(SCORES, route => route.fulfill({ status: 500, json: {} }));
      await page.route('**/pages/SettingsPage.tsx*', route => route.abort());
      for (const path of ['/settings', '/scores', '/live']) {
        await page.goto(path);
        expect((await measure(page, '.state-message > svg')).top, path).toBe(84);
      }
    });
  });
}

test('keeps the side spacing even around the breakpoints', async ({ page }) => {
  await mockPages(page);
  for (const [path, block] of [
    ['/scores', '.feed-scores__toolbar:has(.feed-search)'],
    ['/settings', '.settings-page__header'],
    ['/live', '.live-section__heading'],
  ]) {
    await page.goto(path);
    let previous = 12;
    for (const width of [540, 541, 560, 561, 760, 761]) {
      await page.setViewportSize({ width, height: 844 });
      const { left } = await measure(page, block);
      expect(left, `${path} at ${width}px`).toBeGreaterThanOrEqual(12);
      if (width % 10 === 1) expect(left - previous, `${path} at ${width}px`).toBeLessThanOrEqual(1);
      previous = left;
    }
  }
});

for (const width of [390, 768, 1366]) {
  test(`reserves the single-line Twitch card size while streams load at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await mockPages(page);
    await mockSolidImage(page, 'https://static-cdn.jtvnw.net/**-1920x1080.jpg?**', 1920, 1080, '#9147ff');
    let releaseSync!: () => void;
    const pending = new Promise<void>(resolve => { releaseSync = resolve; });
    await page.route('**/api/v2/items/sync?**', async route => {
      await pending;
      await route.fallback();
    });

    await page.goto('/live');
    const streams = page.getByRole('region', { name: 'Streams' });
    const skeleton = streams.locator('.live-event-skeleton').first();
    await expect(skeleton).toBeVisible();
    const loading = await measureBox(skeleton);
    releaseSync();

    const card = streams.locator('.live-event--twitch');
    await expect(card.getByRole('heading', { name: 'Final' })).toBeVisible();
    await card.locator('img').evaluate((image: HTMLImageElement) => image.decode());
    const loaded = await measureBox(card);
    expect(loading.width).toBeCloseTo(loaded.width, 0);
    expect(loading.height).toBeCloseTo(loaded.height, 0);
  });
}
