import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 320, height: 500 }, locale: 'ru-RU' });

test('settings help flips around its trigger and stays on screen while scrolling', async ({ page }) => {
  await page.goto('/__verify/vk-gallery/settings');
  const threshold = page.locator('.settings-row:has(.settings-page__threshold) .setting-label');
  const button = threshold.getByRole('button');
  const help = threshold.locator('[popover]');
  await expect(button).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await button.evaluate(element => element.scrollIntoView({ block: 'end' }));
  await button.press('Enter');
  await expect(help).toBeVisible();

  const gaps = () => threshold.evaluate(label => {
    const trigger = label.querySelector('button')!.getBoundingClientRect();
    const note = label.querySelector('[popover]')!.getBoundingClientRect();
    return {
      above: Math.round(trigger.top - note.bottom),
      below: Math.round(note.top - trigger.bottom),
      inside: note.left >= 16 && note.right <= innerWidth - 16 && note.top >= 16 && note.bottom <= innerHeight - 16,
    };
  });

  await expect.poll(gaps).toMatchObject({ above: 8, inside: true });
  await button.evaluate(element => element.scrollIntoView({ block: 'start' }));
  await expect.poll(gaps).toMatchObject({ below: 8, inside: true });
  await page.keyboard.press('Escape');
  await expect(help).toBeHidden();
  await expect(button).toBeFocused();
});
