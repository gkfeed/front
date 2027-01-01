import { expect, test, type Page } from '@playwright/test';
import { mockTikTokLayout } from './mockReader';
import { mockSession } from './mockSession';

// Catppuccin Mocha --color-focus.
const RING = { 'outline-style': 'solid', 'outline-width': '2px', 'outline-color': 'rgb(180, 190, 254)' };

test.use({ colorScheme: 'dark' });

async function expectRing(page: Page, selector: string, offset: string) {
  const element = page.locator(selector).first();
  await element.focus();
  for (const [property, value] of Object.entries({ ...RING, 'outline-offset': offset })) {
    await expect(element).toHaveCSS(property, value);
  }
}

test('keyboard focus uses one ring and a mouse click shows none', async ({ page }) => {
  await page.goto('/__verify/vk-gallery/settings');
  const choice = page.locator('.settings-menu__choice').first();
  await choice.click();
  await expect(choice).toHaveCSS('outline-style', 'none');

  await page.keyboard.press('Tab');
  await expectRing(page, '.settings-menu__choice', '2px');
  await expectRing(page, 'main input[role="switch"]', '2px');
  await expectRing(page, 'main summary', '2px');

  await page.getByRole('link', { name: 'List', exact: true }).click();
  await page.keyboard.press('Tab');
  await expectRing(page, '.feed-filters button[aria-pressed="true"]', '-4px');
  await page.locator('a.feed').first().click();
  await page.keyboard.press('Tab');
  await expectRing(page, '.feed-details__back', '2px');
});

test('TikTok comment buttons use the shared focus ring', async ({ page }) => {
  await mockSession(page);
  await mockTikTokLayout(page);
  await page.goto('/reader');
  await expect(page.locator('.tiktok-comments__toggle')).toBeVisible();
  await page.keyboard.press('Tab');
  await expectRing(page, '.tiktok-comments__toggle', '2px');
});
