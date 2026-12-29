import { expect, test } from '@playwright/test';
import { mockSession } from './mockSession';

for (const width of [320, 390, 1366]) {
  test(`feed list supports keyboard filtering and long values at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const types = ['rss', 'vk', 'inst', 'yt', 'telegram', 'reddit', 'tiktok', 'web', 'boosty'];
    await page.route('**/api/v1/list', route => route.fulfill({
      json: types.map((type, id) => ({
        id: id + 1, type, title: type.repeat(80), url: `https://example.org/${type.repeat(80)}`,
      })),
    }));
    await mockSession(page);
    await page.goto('/');
    const search = page.getByRole('searchbox');
    await search.focus();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Add feed' })).toBeFocused();
    const filters = page.getByRole('group', { name: 'Platforms' }).getByRole('button');
    await expect(filters).toHaveCount(types.length + 1); // All plus one filter per platform
    for (const filter of await filters.all()) {
      await page.keyboard.press('Tab');
      await expect(filter).toBeFocused();
    }
    const last = page.getByRole('button', { name: 'Boosty 1' });
    await expect(last).toBeFocused();
    await expect(last).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('listitem')).toHaveCount(1);
    await search.fill('x'.repeat(500));
    await expect(page.getByRole('button', { name: 'Reset filters' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByRole('button', { name: 'Clear search' }).press('Enter');
    await expect(search).toBeFocused();
    await expect(page.getByRole('listitem')).toHaveCount(1);
    const row = page.locator('a.feed');
    if (width <= 390) {
      expect(await row.evaluate(el => el.parentElement!.parentElement!.getBoundingClientRect().left)).toBe(12);
    }
    await row.press('Enter');
    await expect(page).toHaveURL(/\/feed\/9$/);
  });
}
