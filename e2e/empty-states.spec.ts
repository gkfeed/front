import { expect, test, type Page } from '@playwright/test';
import { mockItemSnapshot, mockNoItemChanges } from './mockReader';
import { mockSession } from './mockSession';

const FEEDS = [{ id: 1, title: 'Example news', type: 'rss', url: 'https://example.com/feed.xml' }];

test.use({ viewport: { width: 390, height: 844 } });

async function expectEmptyState(page: Page, title: string) {
  const state = page.locator('.state-message');
  await expect(state.getByRole('heading', { name: title, exact: true })).toHaveCSS('font-size', '18px');
  await expect(state.getByRole('paragraph')).toHaveCSS('font-size', '14px');
  await expect(state.locator('svg')).toHaveCSS('width', '32px');
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

test('offers to add a feed when there are none', async ({ page }) => {
  await mockSession(page);
  await page.route('**/api/v1/list', route => route.fulfill({ json: [] }));
  await page.goto('/');
  await expectEmptyState(page, 'No feeds yet');
  const add = page.locator('.state-message').getByRole('link', { name: 'Add feed' });
  expect((await add.boundingBox())!.height).toBe(44);
  await add.click();
  await expect(page).toHaveURL(/\/create$/);
});

test('keeps the usual empty Live page when a later history check fails', async ({ page }) => {
  await mockSession(page);
  await page.route('**/api/v1/list', route => route.fulfill({ json: FEEDS }));
  await mockItemSnapshot(page, []);
  await mockNoItemChanges(page);
  await page.goto('/live');
  await expect(page.getByText(/^Updated at /)).toBeVisible();
  await page.route('**/api/v1/list', route => route.fulfill({ status: 500, json: {} }));
  await page.route('**/api/v2/items/**', route => route.fulfill({ status: 500, json: {} }));
  await page.getByRole('button', { name: 'Refresh' }).click();
  await expect(page.getByRole('status')).toHaveText('Feed history could not be indexed.');
  await expectEmptyState(page, 'No live events');
});

test('resets a statistics search without results and returns the focus to the field', async ({ page }) => {
  await mockSession(page);
  await page.route('**/api/v1/list', route => route.fulfill({ json: FEEDS }));
  await page.route('**/bff/recommendation-feed-scores?**', route => route.fulfill({
    json: {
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
    },
  }));
  await page.goto('/scores');
  const search = page.getByRole('searchbox');
  await search.fill('missing');
  await expectEmptyState(page, 'No feeds found');
  await expect(page.getByRole('status')).toHaveCount(1);
  await page.getByRole('button', { name: 'Reset search' }).click();
  await expect(search).toBeFocused();
  await expect(search).toHaveValue('');
  await expect(page.getByRole('link', { name: 'Example news' })).toBeVisible();
});
