import { expect, test } from '@playwright/test';
import { mockSession } from './mockSession';

const subscription = {
  title: 'Free games',
  type: 'gog:free',
  url: 'https://www.gog.com/en/',
};
const feed = { id: 4, ...subscription };

test.beforeEach(async ({ page }) => {
  await mockSession(page);
});

test('creates a GOG subscription with the fixed URL and displays its type', async ({ page }) => {
  await page.route('**/api/v1/add', async (route) => {
    expect(route.request().method()).toBe('POST');
    expect(route.request().postDataJSON()).toEqual(subscription);
    await route.fulfill({ json: { created: true, item: feed } });
  });
  await page.route('**/api/v1/list', (route) => route.fulfill({ json: [feed] }));
  await page.route('**/bff/feed-type?**', (route) => route.fulfill({ json: { type: 'web', confidence: 1 } }));
  await page.route('**/bff/open-graph?**', (route) => route.fulfill({ status: 503 }));

  await page.goto('/create');
  const url = page.getByLabel('URL', { exact: true });
  await url.fill('https://example.com/feed.xml');
  await page.getByRole('button', { name: 'Type Web' }).click();
  await page.getByText('GOG giveaways', { exact: true }).click();
  await expect(url).toHaveValue(subscription.url);
  await expect(url).not.toBeEditable();
  await page.getByRole('button', { name: 'Type GOG giveaways' }).click();
  await page.getByText('Web', { exact: true }).click();
  await expect(url).toHaveValue('https://example.com/feed.xml');
  await expect(url).toBeEditable();
  await page.getByRole('button', { name: 'Type Web' }).click();
  await page.getByText('GOG giveaways', { exact: true }).click();
  await expect(url).toHaveValue(subscription.url);
  await page.getByLabel('Title').fill(subscription.title);
  await page.getByRole('button', { name: 'Add feed' }).click();
  await expect(page.getByText('Feed source saved.')).toBeVisible();

  await page.goto('/');
  const card = page.getByRole('link', { name: 'Open feed Free games' });
  await expect(card.getByRole('img', { name: 'GOG giveaways feed type' })).toBeVisible();
  await expect(card.getByText(subscription.url)).toBeVisible();
  await card.click();
  await expect(page.getByRole('img', { name: 'GOG giveaways feed type' })).toBeVisible();
});

test('reads GOG giveaway deadlines and handles an empty feed between promotions', async ({ page }) => {
  const offers = [
    { id: 20, feed_id: 4, title: 'First game', link: 'https://www.gog.com/en/game/first_game', text: 'Offer ends: 2026-12-05T10:00:00+00:00' },
    { id: 10, feed_id: 4, title: 'Second game', link: 'https://www.gog.com/en/game/second_game', text: 'Offer end date unknown' },
  ];
  let items: typeof offers = [];
  await page.route('**/api/v1/list', (route) => route.fulfill({ json: [feed] }));
  await page.route('**/api/v2/items/sync?**', (route) => route.fulfill({ json: {
    items, next_cursor: '', has_more: false, sync_cursor: 'initial',
  } }));
  await page.route('**/api/v2/items/changes?**', (route) => route.fulfill({ json: {
    upserted: items, deleted_ids: [], next_cursor: items.length ? 'updated' : 'initial', has_more: false,
  } }));
  await page.route('**/bff/open-graph?**', (route) => route.fulfill({ status: 503 }));

  await page.goto('/reader');
  await expect(page.getByRole('heading', { name: 'You’re all caught up' })).toBeVisible();

  items = offers;
  await page.getByRole('button', { name: 'Check again' }).click();
  for (const [index, offer] of offers.entries()) {
    if (index > 0) await page.getByRole('button', { name: 'Keep' }).click();
    await expect(page.getByRole('heading', { name: offer.title })).toBeVisible();
    await expect(page.getByText(offer.text)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Open original' })).toHaveAttribute('href', offer.link);
  }
});
