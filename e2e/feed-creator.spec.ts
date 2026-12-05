import { expect, test } from '@playwright/test';

import { mockSession } from './mockSession';

const sharedWishlist = 'https://store.steampowered.com/wishlist/profiles/76561198000000000/?sort=discount&st=123456789&cc=DE';
const steamUrls = [
  sharedWishlist,
  'https://steamcommunity.com/profiles/76561198000000000/',
  'https://store.steampowered.com/wishlist/profiles/76561198000000000/?cc=DE',
  'https://steamcommunity.com/profiles/76561198000000000/?cc=JP',
];

test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/list', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/v1/add', (route) => route.fulfill({ status: 201 }));
  await page.route('**/bff/feed-type?**', (route) => route.fulfill({ json: { type: 'web', confidence: 1 } }));
  await page.route('**/bff/open-graph?**', (route) => route.fulfill({ status: 502 }));
  await mockSession(page);
});

for (const url of steamUrls) {
  test(`creates a Steam Wishlist feed with ${url}`, async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Create', exact: true }).click();
    await page.getByText('By URL', { exact: true }).click();

    const urlField = page.getByLabel('URL', { exact: true });
    const sharingHint = /select Share, and paste the full link/;
    await expect(urlField).not.toHaveAccessibleDescription(sharingHint);

    const title = 'Steam discounts';
    await page.getByLabel('Title').fill(title);
    await urlField.fill(url);
    if (url.startsWith('https://steamcommunity.com/')) {
      await page.getByRole('button', { name: 'Type Web' }).click();
      await page.getByRole('radiogroup', { name: 'Type' }).getByText('Steam Wishlist', { exact: true }).click();
    }
    await expect(urlField).toHaveAccessibleDescription(sharingHint);
    const [request] = await Promise.all([
      page.waitForRequest('**/api/v1/add'),
      page.getByRole('button', { name: 'Add feed' }).click(),
    ]);

    expect(request.method()).toBe('POST');
    expect(request.postDataJSON()).toEqual({ title, type: 'steam:wishlist', url });
    await expect(page.getByText('Feed source saved.')).toBeVisible();
    await expect(urlField).not.toHaveAccessibleDescription(sharingHint);
  });
}

test('creates a Steam Wishlist from a shared URL without a metadata lookup', async ({ page }) => {
  const lookups: string[] = [];
  await page.route(/\/bff\/(feed-type|open-graph)\?/, (route) => {
    lookups.push(route.request().url());
    return route.fulfill({ status: 503 });
  });
  await page.clock.install();
  await page.goto('/create');
  await page.getByText('By URL', { exact: true }).click();
  await page.getByRole('textbox', { name: 'URL', exact: true }).fill(sharedWishlist);
  await expect(page.getByRole('button', { name: 'Type Steam Wishlist' })).toBeVisible();
  await expect(page.getByLabel('Title')).toHaveValue('Steam Wishlist');
  await page.clock.runFor(600);
  expect(lookups).toEqual([]);
  const [request] = await Promise.all([
    page.waitForRequest('**/api/v1/add'),
    page.getByRole('button', { name: 'Add feed' }).click(),
  ]);
  expect(request.postDataJSON()).toEqual({
    title: 'Steam Wishlist',
    type: 'steam:wishlist',
    url: sharedWishlist,
  });
  await expect(page.getByText('Feed source saved.')).toBeVisible();
});

test.describe('Russian feed creator', () => {
  test.use({ locale: 'ru-RU' });

  test('explains how to share a Steam wishlist in Russian', async ({ page }) => {
    await page.goto('/create');
    await page.getByText('По ссылке', { exact: true }).click();
    const url = page.getByLabel('URL', { exact: true });
    await url.fill(sharedWishlist);

    await expect(url).toHaveAccessibleDescription(
      /нажмите «Поделиться» и вставьте ссылку целиком/,
    );
  });
});
