import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, locale: 'ru-RU' });

test('settings help targets align beside switches and open independently', async ({ page }) => {
  await page.goto('/__verify/vk-gallery/settings');
  const rows = page.locator('.settings-row').filter({ has: page.getByRole('switch') });
  const buttons = rows.locator('.setting-label button');
  await expect(buttons).toHaveCount(2);
  const positions = await buttons.evaluateAll(elements => elements.map(element => element.getBoundingClientRect().x));
  expect(positions[0]).toBe(positions[1]);

  const row = rows.first();
  const button = buttons.first();
  const toggle = row.getByRole('switch');
  const checked = await toggle.isChecked();
  const help = row.locator('[popover]');
  await expect(button).toHaveCSS('width', '44px');
  await expect(button).toHaveCSS('height', '44px');
  await button.click({ position: { x: 43, y: 22 } });
  await expect(help).toBeVisible();
  await expect(toggle).toBeChecked({ checked });
  await page.keyboard.press('Escape');
  await expect(help).toBeHidden();

  await toggle.focus();
  await page.keyboard.press('Shift+Tab');
  await expect(button).toBeFocused();
  await expect(button).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Enter');
  await expect(help).toBeVisible();
  await expect(toggle).toBeChecked({ checked });
});
