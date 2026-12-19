import { expect, test } from '@playwright/test';
import { mockSession } from './mockSession';

const feed = {
  id: 4,
  title: 'Epic Games Store free games',
  type: 'epic:freegames',
  url: 'https://store.epicgames.com/en-US/free-games',
};

test.use({ timezoneId: 'UTC' });

test.beforeEach(async ({ page }) => {
  await mockSession(page);
});

test('displays the type of an existing Epic subscription', async ({ page }) => {
  await page.route('**/api/v1/list', (route) => route.fulfill({ json: [feed] }));
  await page.goto('/');
  const card = page.getByRole('link', { name: `Open feed ${feed.title}` });
  await expect(card.getByRole('img', { name: 'Epic Games Store feed type' })).toBeVisible();
});

test('shows the giveaway deadline and store link with a game preview', async ({ page }) => {
  await page.route('**/api/v1/list', (route) => route.fulfill({ json: [feed] }));
  const link = 'https://store.epicgames.com/en-US/p/example-game';
  const text = 'Free from 2026-12-03T16:00:00+00:00 until 2026-12-10T16:00:00+00:00';
  const image = 'https://example.com/epic-cover.svg';
  await page.route('**/api/v2/items/sync?**', (route) => route.fulfill({
    json: {
      items: [{ id: 20, feed_id: feed.id, link, title: 'Example Game', text }],
      next_cursor: '', has_more: false, sync_cursor: 'sync',
    },
  }));
  await page.route('**/api/v2/items/changes?**', (route) => route.fulfill({
    json: { upserted: [], deleted_ids: [], next_cursor: 'sync', has_more: false },
  }));
  await page.route('**/bff/open-graph?**', (route) => route.fulfill({
    json: { url: link, title: 'Example Game on Epic', description: null, image, video: null, siteName: 'Epic Games Store', type: 'product', providerData: null },
  }));
  await page.route(image, (route) => route.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360"/></svg>',
  }));

  await page.goto('/reader');
  const card = page.locator('.reader-card');
  await expect(card.locator('.reader-card__preview img')).toBeVisible();
  await expect(card.getByRole('heading', { name: 'Example Game', exact: true })).toBeVisible();
  await expect(card.getByText('Free from', { exact: true })).toBeVisible();
  await expect(card.getByText('Dec 3, 2026', { exact: true })).toBeVisible();
  await expect(card.getByText('Free until', { exact: true })).toBeVisible();
  await expect(card.getByText('Dec 10, 2026', { exact: true })).toBeVisible();
  const storeLink = card.getByRole('link', { name: 'Open in Epic Games Store' });
  await expect(storeLink).toHaveAttribute('href', link);
  await expect(storeLink.locator('img')).toBeVisible();
});
