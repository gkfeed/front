import { expect, test } from '@playwright/test';
import { mockItemSnapshot, mockOpenGraphPreview } from './mockReader';
import { mockSession } from './mockSession';

const subscription = {
  title: 'Free games',
  type: 'gog:free',
  url: 'https://www.gog.com/en/',
};
const feed = { id: 4, userid: 1, ...subscription };

test.beforeEach(async ({ page }) => {
  await mockSession(page);
});

test('creates a GOG subscription with the fixed URL and displays its type', async ({ page }) => {
  let subscribed = false;
  await page.route('**/api/v2/feeds', async (route) => {
    expect(route.request().method()).toBe('POST');
    expect(route.request().postDataJSON()).toEqual(subscription);
    subscribed = true;
    await route.fulfill({ json: { results: [{ created: true, item: feed }] } });
  });
  await page.route('**/api/v1/list', (route) => route.fulfill({ json: subscribed ? [feed] : [] }));

  await page.goto('/create');
  await page.getByText('By URL', { exact: true }).click();
  const url = page.getByLabel('Link', { exact: true });
  await url.fill('https://example.com/feed.xml');
  await page.getByText('Additional settings').click();
  await page.getByRole('button', { name: 'Type Automatic' }).click();
  await page.getByText('GOG giveaways', { exact: true }).click();
  await expect(url).toHaveValue(subscription.url);
  await expect(url).not.toBeEditable();
  await page.getByRole('button', { name: 'Type GOG giveaways' }).click();
  await expect(page.getByRole('button', { name: 'Paste from clipboard' })).toHaveCount(0);
  await page.getByText('Web', { exact: true }).click();
  await expect(url).toHaveValue('https://example.com/feed.xml');
  await expect(url).toBeEditable();
  await page.getByRole('button', { name: 'Type Web' }).click();
  await page.getByText('GOG giveaways', { exact: true }).click();
  await expect(url).toHaveValue(subscription.url);
  await page.getByLabel('Title (optional)').fill(subscription.title);
  await page.getByRole('button', { name: 'Add feed' }).click();
  await expect(page.getByText('Feed source saved.')).toBeVisible();

  await page.goto('/');
  const card = page.getByRole('link', { name: 'Open feed Free games' });
  await expect(card.getByRole('img', { name: 'GOG giveaways feed type' })).toBeVisible();
  await expect(card.getByText('gog.com/en/')).toBeVisible();
  await card.click();
  await expect(page.getByRole('img', { name: 'GOG giveaways feed type' })).toBeVisible();
});

test('reads GOG giveaway deadlines and handles an empty feed between promotions', async ({ page }) => {
  const offers = [
    { id: 20, feed_id: 4, title: 'First game', link: 'https://www.gog.com/en/game/first_game', text: 'Offer ends: 2026-12-05T10:00:00+00:00' },
    { id: 10, feed_id: 4, title: 'Second game', link: 'https://www.gog.com/en/game/second_game', text: 'Offer end date unknown' },
  ];
  const items: typeof offers = [];
  await page.route('**/api/v1/list', (route) => route.fulfill({ json: [feed] }));
  await mockItemSnapshot(page, items, 'initial');
  await page.route('**/api/v2/items/changes?**', (route) => route.fulfill({ json: {
    upserted: items, deleted_ids: [], next_cursor: items.length ? 'updated' : 'initial', has_more: false,
  } }));
  await mockOpenGraphPreview(page, { url: offers[0].link });

  await page.goto('/reader?view=scroll');
  await expect(page.getByRole('heading', { name: 'You’re all caught up' })).toBeVisible();

  items.push(...offers);
  await page.getByRole('button', { name: 'Check again' }).click();
  for (const offer of offers) {
    const heading = page.getByRole('heading', { name: offer.title });
    const card = page.locator('.reader-card').filter({ has: heading });
    await expect(heading).toBeVisible();
    await expect(card.getByText(offer.text)).toBeVisible();
    await expect(card.getByRole('link', { name: 'Open original' })).toHaveAttribute('href', offer.link);
  }
});
