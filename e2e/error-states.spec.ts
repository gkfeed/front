import { expect, test, type Page } from '@playwright/test';
import { mockItemSnapshot, mockNoItemChanges, mockOpenGraphPreview } from './mockReader';
import { mockSession } from './mockSession';

const FEEDS = [{ id: 1, title: 'Example news', type: 'rss', url: 'https://example.com/feed.xml' }];
const STORY = { id: 10, feed_id: 1, link: 'https://example.com/story', title: 'Example story', text: '' };
const MATCH = { ...STORY, link: 'https://www.hltv.org/matches/2397001/alpha-vs-bravo', title: 'Alpha vs Bravo' };
const ARTICLE = {
  url: STORY.link, title: STORY.title, byline: null, excerpt: null, blocks: [{ type: 'paragraph', text: 'Article text.' }],
};
const openSettings = (block: string) => (page: Page) => page.locator(`${block} > summary`).click();
const openArticle = (page: Page) => page.getByRole('link', { name: 'Read article', exact: true }).click();
const openSummary = async (page: Page) => {
  await openArticle(page);
  await page.getByRole('button', { name: 'Summary' }).click();
};

test.use({ viewport: { width: 390, height: 844 } });

for (const { name, path, request, title, open, items = [], loaded, focus } of [
  { name: 'feeds', path: '/', request: '**/api/v1/list', title: 'Could not load your feeds', loaded: 'Example news', focus: '#main' },
  { name: 'feed', path: '/feed/1', request: '**/api/v1/list', title: 'Could not load this feed', loaded: 'Example news', focus: '#main' },
  { name: 'statistics', path: '/scores', request: '**/bff/recommendation-feed-scores?**', title: 'Could not load statistics', loaded: 'Not enough data yet', focus: '#main' },
  { name: 'reader', path: '/reader?view=review', request: '**/api/v2/items/sync?**', title: 'Could not load your feed items', loaded: 'You’re all caught up', focus: '#main' },
  { name: 'live', path: '/live', request: '**/api/v2/items/sync?**', title: 'Could not load live events', loaded: 'No live events', focus: '#main' },
  { name: 'live section', path: '/live', request: '**/bff/hltv-live?**', items: [MATCH], title: 'Could not update this section', loaded: 'No live events', focus: '#main' },
  { name: 'session', path: '/', request: '**/api/v2/me', title: 'Could not check your session', loaded: 'Example news', focus: '#main' },
  { name: 'presets', path: '/create', request: '**/api/v1/list', title: 'Could not load your feeds', loaded: 'Inbox', focus: '#main' },
  { name: 'passkeys', path: '/settings', request: '**/api/v1/auth/credentials', open: openSettings('.passkeys'), title: 'Could not load passkeys', loaded: 'No passkeys yet.', focus: '.passkeys > summary' },
  { name: 'access keys', path: '/settings', request: '**/api/v2/mcp-keys', open: openSettings('.mcp'), title: 'Could not load access keys', loaded: 'New key', focus: '.mcp > summary' },
  { name: 'article', path: '/reader?view=review', request: '**/bff/article?**', items: [STORY], open: openArticle, title: 'Could not extract the article text', loaded: 'Article text.', focus: '.article-reader__content' },
  { name: 'summary', path: '/reader?view=review', request: '**/bff/article-summary?**', items: [STORY], open: openSummary, title: 'Could not generate a summary', loaded: 'Short summary.', focus: '.article-reader__content' },
]) {
  test(`offers a working retry when ${name} fails to load`, async ({ page }) => {
    await page.route('**/bff/**', route => route.fulfill({ status: 404 }));
    await mockOpenGraphPreview(page, { url: STORY.link, title: STORY.title, type: 'article' });
    await page.route('**/bff/recommendation-feed-scores?**', route => route.fulfill({
      json: { classificationVersion: 2, viewedThresholdMs: 20000, feeds: [] },
    }));
    await page.route('**/bff/hltv-live?**', route => route.fulfill({ json: { eventIds: [] } }));
    await page.route('**/bff/article?**', route => route.fulfill({ json: ARTICLE }));
    await page.route('**/bff/article-summary?**', route => route.fulfill({ json: { summary: 'Short summary.' } }));
    await page.route('**/api/v1/list', route => route.fulfill({ json: FEEDS }));
    await page.route('**/api/v1/auth/credentials', route => route.fulfill({ json: [] }));
    await page.route('**/api/v2/mcp-keys', route => route.fulfill({ json: [] }));
    await mockItemSnapshot(page, items);
    await mockNoItemChanges(page);
    await mockSession(page);
    let failing = true;
    let requests = 0;
    await page.route(request, (route) => {
      requests += 1;
      return failing ? route.fulfill({ status: 500, json: {} }) : route.fallback();
    });

    await page.goto(path);
    await open?.(page);
    const alert = page.getByRole('alert').filter({ hasText: title });
    await expect(alert.getByRole('heading', { name: title })).toBeVisible();
    await expect(alert.getByRole('paragraph')).toBeVisible();
    const retry = page.locator('.state-message').getByRole('button', { name: 'Try again' });
    expect((await retry.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    const failedRequests = requests;
    await retry.focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => requests).toBeGreaterThan(failedRequests);
    await expect(retry).toBeFocused();

    failing = false;
    await page.keyboard.press('Enter');
    await expect(page.getByText(loaded, { exact: true }).first()).toBeVisible();
    await expect(page.locator('.state-message--error')).toHaveCount(0);
    await expect(page.locator(focus)).toBeFocused();
  });
}

test('shows a retry instead of a blank page when a page module fails to load', async ({ page }) => {
  await mockSession(page);
  await page.route('**/api/v1/list', route => route.fulfill({ json: FEEDS }));
  await page.route('**/pages/SettingsPage.tsx*', route => route.abort());
  await page.goto('/settings');
  await expect(page.getByRole('alert')).toHaveText('Could not open the pageCheck your connection and try again.');
  await page.getByRole('link', { name: 'List' }).click();
  await expect(page.getByText('Example news')).toBeVisible();
  await page.goto('/settings');
  await expect(page.getByRole('alert')).toBeVisible();
  await page.unroute('**/pages/SettingsPage.tsx*');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator('.settings-page')).toBeVisible();
});
