import { expect, test } from '@playwright/test';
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
