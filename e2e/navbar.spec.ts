import { expect, test } from '@playwright/test';

import { mockSession } from './mockSession';

test.use({ locale: 'ru-RU' });

for (const width of [320, 360, 390]) {
  test(`navbar controls do not overlap at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await page.route('**/bff/**', (route) => route.fulfill({ status: 500, json: {} }));
    await page.route('**/api/**', (route) => route.fulfill({ status: 500, json: {} }));
    await mockSession(page);
    await page.goto('/reader');

    const nav = page.locator('.nav');
    const live = nav.getByRole('link', { name: 'Эфир' });
    const fullscreen = nav.getByRole('button', { name: 'Открыть чтение во весь экран' });
    await expect(live).toBeVisible();
    await expect(fullscreen).toBeVisible();
    const liveBox = (await live.boundingBox())!;
    expect(liveBox.x + liveBox.width).toBeLessThanOrEqual((await fullscreen.boundingBox())!.x);

    const menu = nav.getByRole('button', { name: 'Меню' });
    await menu.click();
    const listBox = (await nav.getByRole('list').boundingBox())!;
    expect(listBox.x).toBeGreaterThanOrEqual(0);
    expect(listBox.x + listBox.width).toBeLessThanOrEqual(width);
    await nav.getByRole('link', { name: 'Статистика лент' }).click();
    await expect(page).toHaveURL(/\/scores$/);
    await expect(nav.getByRole('list')).toBeHidden();
  });
}
