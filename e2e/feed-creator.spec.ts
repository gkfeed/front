import { expect, test } from '@playwright/test';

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
  await page.addInitScript(() => {
    window.localStorage.setItem(
      'gkfeed.credentials',
      JSON.stringify({ username: 'automation', password: 'secret' }),
    );
  });
});

for (const url of steamUrls) {
  test(`creates a Steam Wishlist feed with ${url}`, async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Create', exact: true }).click();
    await page.getByRole('tab', { name: 'Manual' }).click();

    const urlField = page.getByLabel('URL');
    const sharingHint = /select Share, and paste the full link/;
    await expect(urlField).not.toHaveAccessibleDescription(sharingHint);

    await page.getByRole('button', { name: 'Type Web' }).click();
    await page.getByRole('radiogroup', { name: 'Type' }).getByText('Steam Wishlist', { exact: true }).click();
    await expect(urlField).toHaveAccessibleDescription(sharingHint);

    const title = 'Steam discounts';
    await page.getByLabel('Title').fill(title);
    await urlField.fill(url);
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

test('creates a Steam Wishlist from a shared URL alone', async ({ page }) => {
  await page.goto('/create');
  await page.getByRole('textbox', { name: 'URL', exact: true }).fill(sharedWishlist);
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
    await page.getByRole('tab', { name: 'Вручную' }).click();
    await page.getByRole('button', { name: 'Тип Web' }).click();
    await page.getByRole('radiogroup', { name: 'Тип' }).getByText('Steam Wishlist', { exact: true }).click();

    await expect(page.getByLabel('URL')).toHaveAccessibleDescription(
      /нажмите «Поделиться» и вставьте ссылку целиком/,
    );
  });
});
