import { expect, test } from '@playwright/test';
import { mockSession } from './mockSession';
import { mockItemSnapshot, mockNoItemChanges, mockOpenGraphPreview } from './mockReader';

test.describe('settings choices', () => {
  test.use({ locale: 'ru-RU' });

  test('stacks the viewing threshold with equal controls on narrow cards', async ({ page }) => {
    await page.goto('/__verify/vk-gallery/settings');
    const threshold = page.locator('.settings-page__threshold');
    const reading = page.locator('.settings-page__section').filter({ has: threshold });
    const choices = reading.locator('.settings-menu__choices').last();
    const help = reading.locator('.setting-label button');
    await expect(threshold).toBeVisible();

    for (const width of [320, 390, 503]) {
      await page.setViewportSize({ width, height: 844 });
      const control = await threshold.boundingBox();
      const label = await help.boundingBox();
      expect(control!.y).toBeGreaterThanOrEqual(label!.y + label!.height);
      expect(control!.width).toBe((await choices.boundingBox())!.width);
      const widths = await threshold.locator('button, input').evaluateAll(elements =>
        elements.map(element => element.getBoundingClientRect().width));
      expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(1);
    }

    await page.setViewportSize({ width: 1366, height: 768 });
    const control = await threshold.boundingBox();
    const label = await help.boundingBox();
    expect(control!.x).toBeGreaterThanOrEqual(label!.x + label!.width);
  });

  test('keeps equal columns or stacks the entire group when labels no longer fit', async ({ page }) => {
    await mockSession(page);
    await page.route('**/api/v1/list', (route) => route.fulfill({ json: [] }));
    await page.goto('/settings');
    await page.locator('.settings-page__plugins summary').click();
    const groups = page.locator('.settings-menu__choices');
    await expect(groups).toHaveCount(5);

    for (const width of [390, 320, 375, 980, 1366]) {
      await page.setViewportSize({ width, height: 844 });
      await expect.poll(() => groups.evaluateAll((elements) => elements.map((group) => {
        const buttons = Array.from(group.querySelectorAll('button'));
        const first = buttons[0];
        if (group.parentElement!.scrollWidth > group.parentElement!.clientWidth) return 'overflow';
        if (buttons.some((button) => Math.abs(button.offsetWidth - first.offsetWidth) > 1
          || button.scrollWidth > button.clientWidth)) return 'uneven or overflowing';
        if (buttons.every((button) => button.offsetTop === first.offsetTop)) return 'row';
        if (buttons.every((button) => button.offsetLeft === first.offsetLeft)) return 'column';
        return 'partial row';
      }))).toEqual(['row', 'row', width === 320 ? 'column' : 'row', 'row', 'row']);
    }
  });
});

test('protects the standalone settings route', async ({ page }) => {
  await page.route('**/api/v2/me', (route) => route.fulfill({ status: 401 }));
  await page.goto('/settings');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { name: 'Sign in to GKFEED' })).toBeVisible();
});

test('keeps standalone Settings readable in the dark theme on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/v1/list', (route) => route.fulfill({ json: [] }));
  await mockSession(page);
  await page.addInitScript(() => {
    localStorage.setItem('gkfeed.theme', 'dark');
  });
  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
  expect(await page.evaluate(() => {
    const page = document.querySelector('.settings-page')!;
    return {
      noOverflow: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      textMatchesPageInk: getComputedStyle(page).color === getComputedStyle(document.body).color,
    };
  })).toEqual({ noOverflow: true, textMatchesPageInk: true });
  await page.getByText('Plugins', { exact: true }).click();
  const tiktok = page.getByRole('switch', { name: 'TikTok', exact: true });
  await tiktok.press('Space');
  await expect(tiktok).toBeFocused();
  await expect(tiktok).not.toBeChecked();
  const preview = page.getByRole('radio', { name: 'Preview', exact: true });
  await expect(preview).toBeDisabled();

  await page.reload();
  await page.getByText('Plugins', { exact: true }).click();
  await expect(tiktok).not.toBeChecked();
  await page.getByText('TikTok', { exact: true }).click();
  await expect(tiktok).toBeChecked();
  await expect(preview).toBeEnabled();
});

test('fits the settings cards on a laptop and keeps threshold help accessible', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await mockSession(page);
  await page.route('**/api/v1/list', (route) => route.fulfill({ json: [] }));
  await page.goto('/settings');
  const plugins = page.getByText('Plugins', { exact: true });
  await expect(plugins).toBeInViewport();
  await expect(page.getByRole('switch', { name: 'TikTok' })).toBeHidden();
  await page.getByRole('button', { name: 'Viewing threshold (seconds)' }).click();
  const help = page.getByText('Delete before this time', { exact: false });
  await expect(help).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(help).toBeHidden();
  await page.getByRole('button', { name: 'Decrease threshold' }).click();
  await page.reload();
  await expect(page.getByRole('spinbutton')).toHaveValue('19');
});

test('maps legacy light mode to Latte and remembers Mocha', async ({ page }) => {
  await page.route('**/api/v1/list', (route) => route.fulfill({ json: [] }));
  await mockSession(page);
  await page.addInitScript(() => {
    if (!localStorage.getItem('gkfeed.theme')) localStorage.setItem('gkfeed.theme', 'light');
  });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/settings');
  const appearance = page.getByRole('radiogroup', { name: 'Appearance' });
  await expect(appearance.getByRole('radio')).toHaveCount(2);
  await expect(appearance.getByRole('radio', { name: 'Catppuccin Latte theme' })).toBeChecked();
  const mocha = appearance.getByRole('radio', { name: 'Catppuccin Mocha theme' });
  await mocha.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'mocha');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.reload();
  await expect(mocha).toBeChecked();
});

test('syncs plugin and Reader preferences across tabs without retaining TikTok capabilities', async ({ page, context }) => {
  await context.route('**/api/v1/list', (route) => route.fulfill({ json: [] }));
  const link = 'https://www.tiktok.com/@creator/video/123';
  await mockItemSnapshot(context, [{ id: 20, feed_id: 4, link, title: 'TikTok test', text: '' }]);
  await mockNoItemChanges(context, 'changes');
  await mockOpenGraphPreview(context, { url: link, title: 'TikTok test' });
  await context.route('https://www.tiktok.com/player/**', (route) => route.fulfill({ contentType: 'text/html', body: '<p>Fixture player</p>' }));
  await mockSession(context);
  await page.goto('/settings');
  const reader = await context.newPage();
  await reader.setViewportSize({ width: 390, height: 844 });
  await reader.goto('/reader');
  await expect(reader.locator('iframe[src*="tiktok.com/player"]')).toHaveCount(1);
  await expect(reader.locator('html')).toHaveAttribute('data-reader-fullscreen', 'true');

  await page.getByText('Plugins', { exact: true }).click();
  await page.getByRole('radiogroup', { name: 'TikTok items', exact: true })
    .getByRole('radio', { name: 'Hide', exact: true }).click();
  await expect(reader.locator('.reader-card')).toHaveCount(0);
  await expect(reader.getByRole('heading', { name: 'You’re all caught up' })).toBeVisible();
  await page.getByRole('switch', { name: 'TikTok', exact: true }).uncheck();
  await expect(reader.locator('.reader-card--short-video')).toHaveCount(0);
  await expect(reader.locator('iframe')).toHaveCount(0);
  await expect(reader.locator('html')).not.toHaveAttribute('data-reader-fullscreen', 'true');
  await expect(reader.getByRole('heading', { name: 'TikTok test' })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('gkfeed.pluginSettings.tiktok.v1')!).hideItems)).toBe(true);

  await page.getByRole('radio', { name: 'Scroll', exact: true }).click();
  await expect(reader.getByRole('region', { name: 'Scroll view' })).toBeVisible();
  await reader.goto('/reader?view=review');
  await expect(reader.getByRole('region', { name: 'Review view' })).toBeVisible();
  await expect(reader.locator('iframe')).toHaveCount(0);
  await reader.close();
});

test('prunes disabled Live candidates for every account from Settings without scanning', async ({ page }) => {
  let discoveries = 0;
  await page.route('**/api/v1/list', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/v2/items/sync?**', (route) => {
    discoveries += 1;
    return route.fulfill({ json: { items: [], next_cursor: '', has_more: false, sync_cursor: 'sync' } });
  });
  await mockSession(page);
  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
  await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('gkfeed-live', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('catalogs', { keyPath: 'username' });
      request.onsuccess = () => resolve(request.result);
    });
    await new Promise<void>((resolve) => {
      const transaction = database.transaction('catalogs', 'readwrite');
      for (const username of ['automation', 'other-account']) {
        transaction.objectStore('catalogs').put({
          username, lastReconciledAt: Date.now(), newestItemId: 100, providerIds: ['twitch', 'hltv', 'onefootball'],
          candidates: ['twitch', 'hltv', 'onefootball'].map((providerId) => ({
            key: `${providerId}:1`, providerId, eventId: '1', deduplicationKey: `${providerId}:1`, feedOrder: 0,
            item: { id: 1, feedId: 1, link: 'https://example.com/event', title: 'Fixture', text: '' },
          })),
        });
      }
      transaction.oncomplete = () => resolve();
    });
    database.close();
    localStorage.setItem('gkfeed.youtube.playbackProgress', 'fixture-preserved');
  });
  await page.getByText('Plugins', { exact: true }).click();
  for (const provider of ['Twitch', 'HLTV', 'OneFootball']) {
    await page.getByRole('switch', { name: provider, exact: true }).uncheck();
  }
  await expect.poll(() => page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('gkfeed-live', 1);
      request.onsuccess = () => resolve(request.result);
    });
    const values = await new Promise<Array<{ candidates: unknown[]; providerIds: string[] }>>((resolve) => {
      const request = database.transaction('catalogs', 'readonly').objectStore('catalogs').getAll();
      request.onsuccess = () => resolve(request.result);
    });
    database.close();
    return values.length === 2 && values.every((value) => value.candidates.length === 0 && value.providerIds.length === 0);
  })).toBe(true);
  expect(await page.evaluate(() => localStorage.getItem('gkfeed.youtube.playbackProgress'))).toBe('fixture-preserved');
  await page.getByRole('link', { name: 'Live', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Open settings' })).toBeVisible();
  expect(discoveries).toBe(0);
  await page.reload();
  await expect(page.getByRole('link', { name: 'Open settings' })).toBeVisible();
  expect(discoveries).toBe(0);
});
