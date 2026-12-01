import { expect, test } from '@playwright/test';

const steamUrls = [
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
    const privacyHint = /set "Game details" to "Public".*even if your profile is public/;
    await expect(urlField).not.toHaveAccessibleDescription(privacyHint);

    await page.getByRole('button', { name: 'Type Web' }).click();
    await page.getByRole('radiogroup', { name: 'Type' }).getByText('Steam Wishlist', { exact: true }).click();
    await expect(urlField).toHaveAccessibleDescription(privacyHint);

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
    await expect(urlField).not.toHaveAccessibleDescription(privacyHint);
  });
}

test.describe('Russian feed creator', () => {
  test.use({ locale: 'ru-RU' });

  test('describes the Steam privacy setting in Russian', async ({ page }) => {
    await page.goto('/create');
    await page.getByRole('tab', { name: 'Вручную' }).click();
    await page.getByRole('button', { name: 'Тип Web' }).click();
    await page.getByRole('radiogroup', { name: 'Тип' }).getByText('Steam Wishlist', { exact: true }).click();

    await expect(page.getByLabel('URL')).toHaveAccessibleDescription(
      /«Доступ к игровой информации» значение «Открытый».*даже у открытого профиля/,
    );
  });
});
