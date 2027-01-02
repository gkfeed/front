import { expect, test } from '@playwright/test';
import { mockSession } from './mockSession';
import { measureBox, mockItemSnapshot, mockNoItemChanges, mockTikTokComments, mockTikTokLayout } from './mockReader';

test.beforeEach(async ({ page }) => {
  await mockNoItemChanges(page);
});

test('TikTok player preference selects preview, controls speed, and reports media errors', async ({ page }) => {
  let playbackRequests = 0;
  await page.route('**/api/v1/list', (route) => route.fulfill({ json: [] }));
  await mockItemSnapshot(page, [{ id: 20, feed_id: 4, link: 'https://www.tiktok.com/@creator/video/123', title: 'TikTok test', text: '' }]);
  await mockTikTokComments(page);
  await page.route('**/bff/tiktok-playback?**', (route) => {
    playbackRequests += 1;
    return route.fulfill({ json: { videoUrl: 'https://v.tiktokcdn.com/test.mp4' } });
  });
  await page.route('https://www.tiktok.com/player/**', (route) => route.fulfill({ contentType: 'text/html', body: '<p>TikTok embed</p>' }));
  // Keep media pending; actual clock acceleration was checked separately with the supplied real post.
  await page.route('**/bff/tiktok-media?**', async (route) => {
    await new Promise<void>((resolve) => page.once('close', () => resolve()));
    await route.abort().catch(() => undefined);
  });
  await mockSession(page);
  await page.goto('/reader');
  await expect(page.locator('iframe[src*="tiktok.com/player"]')).toHaveCount(1);
  expect(playbackRequests).toBe(0);
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByText('Plugins', { exact: true }).click();
  await page.getByRole('radio', { name: 'Preview', exact: true }).click();
  await page.getByRole('link', { name: 'Reader' }).click();
  const video = page.locator('video');
  await expect(video).toHaveCount(1);
  await expect(page.locator('iframe')).toHaveCount(0);
  await video.evaluate((element: HTMLVideoElement) => {
    Object.defineProperty(element, 'duration', { configurable: true, value: 167 });
    element.dispatchEvent(new Event('loadedmetadata'));
    element.dispatchEvent(new Event('loadeddata'));
  });
  await page.locator('.reader-card__preview--tiktok').hover();
  const speed = page.getByRole('button', { name: 'Double playback speed' });
  await expect(speed).toHaveAttribute('aria-pressed', 'true');
  await expect(video).toHaveJSProperty('playbackRate', 2);
  await speed.click();
  await expect(speed).toHaveAttribute('aria-pressed', 'false');
  await expect(video).toHaveJSProperty('playbackRate', 1);
  await speed.click();
  await expect(speed).toHaveAttribute('aria-pressed', 'true');
  await expect(video).toHaveJSProperty('playbackRate', 2);
  await video.evaluate((element) => element.dispatchEvent(new Event('error')));
  await expect(page.getByText('This TikTok is unavailable in the preview.')).toBeVisible();
  await expect(page.locator('iframe')).toHaveCount(0);
  await expect(video).toHaveCount(0);
  await expect(speed).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(
    localStorage.getItem('gkfeed.pluginSettings.tiktok.v1') ?? '{}',
  ).playbackMode)).toBe('preview');
});

test('mobile comments open and close while the unavailable preview shows the creator', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/v1/list', (route) => route.fulfill({ json: [] }));
  await mockItemSnapshot(page, [{ id: 21, feed_id: 4, link: 'https://www.tiktok.com/@creator/video/123', title: 'TikTok test', text: '' }]);
  await page.route('**/bff/tiktok-playback?**', (route) => route.fulfill({ status: 422, json: { error: { code: 'tiktok_post_unavailable' } } }));
  await mockTikTokComments(page, [
    { id: '1', text: 'Example comment', author: 'Viewer', username: 'viewer', avatarUrl: null },
  ]);
  await mockSession(page);
  await page.addInitScript(() => {
    localStorage.setItem('gkfeed.pluginSettings.tiktok.v1', JSON.stringify({ playbackMode: 'preview' }));
  });
  await page.goto('/reader');
  await expect(page.getByText('This TikTok is unavailable in the preview.')).toBeVisible();
  await expect(page.locator('.reader-card__tiktok-author-name')).toHaveText('creator');
  await page.getByRole('button', { name: 'Show comments' }).click();
  const dialog = page.getByRole('dialog', { name: 'Comments' });
  await expect(dialog.getByText('Example comment')).toBeVisible();
  await dialog.getByRole('button', { name: 'Hide comments' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Show comments' })).toBeVisible();
});

test('a post blocked in the server region offers the TikTok player', async ({ page }) => {
  await mockTikTokLayout(page);
  await mockTikTokComments(page);
  await page.route('**/bff/tiktok-playback?**', (route) => route.fulfill({ status: 451, json: { error: { code: 'tiktok_region_restricted' } } }));
  await page.route('https://www.tiktok.com/player/**', (route) => route.fulfill({ contentType: 'text/html', body: '<p>TikTok embed</p>' }));
  await mockSession(page);
  await page.addInitScript(() => {
    localStorage.setItem('gkfeed.pluginSettings.tiktok.v1', JSON.stringify({ playbackMode: 'preview' }));
  });
  await page.goto('/reader');
  await expect(page.getByText('This TikTok is blocked in the server’s country.')).toBeVisible();
  await expect(page.locator('iframe')).toHaveCount(0);
  await page.getByRole('button', { name: 'Watch in TikTok player' }).click();
  await expect(page.frameLocator('iframe[src*="tiktok.com/player"]').getByText('TikTok embed')).toBeVisible();
});

test.describe('Russian TikTok reader', () => {
  test.use({ locale: 'ru-RU', viewport: { width: 320, height: 568 }, permissions: ['clipboard-read', 'clipboard-write'] });

  test('comments fit a narrow phone and keep the footer clear', async ({ page }) => {
    await mockTikTokLayout(page);
    await mockTikTokComments(page, [
      { id: '1', text: 'т'.repeat(200), author: 'Зритель', username: 'viewer', avatarUrl: null },
    ]);
    await mockSession(page);
    await page.goto('/reader');
    await page.getByRole('button', { name: 'Показать комментарии' }).click();
    const dialog = page.getByRole('dialog', { name: 'Комментарии' });
    const close = dialog.getByRole('button', { name: 'Скрыть комментарии' });
    const comment = dialog.locator('.tiktok-comments__comment', { hasText: 'т'.repeat(200) });
    await expect(comment).toBeVisible();
    const panel = await measureBox(dialog);
    const card = await measureBox(comment);
    const toggle = await measureBox(close);
    expect(panel.x).toBeGreaterThan(0);
    expect(panel.x * 2 + panel.width).toBeCloseTo(320);
    expect(panel.y + panel.height).toBeLessThan((await measureBox(page.locator('.reader__footer'))).y);
    expect(card.x + card.width).toBeCloseTo(toggle.x + toggle.width);
    const copy = dialog.getByRole('button', { name: 'Скопировать ссылку' });
    await copy.click();
    await expect(dialog.getByRole('status').filter({ hasText: 'Скопировано' })).toHaveCount(1);
    await expect(copy).toHaveCSS('width', '44px');
    await expect(copy).toHaveCSS('height', '44px');
    const check = await measureBox(copy.locator('svg'));
    const cross = await measureBox(close.locator('svg'));
    expect([check.width, check.height]).toEqual([cross.width, cross.height]);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('https://www.tiktok.com/@creator/video/123');
    await close.click();
    await expect(dialog).toHaveCount(0);
  });
});

test.describe('Russian TikTok comment toolbar on a computer', () => {
  test.use({ locale: 'ru-RU', permissions: ['clipboard-read', 'clipboard-write'] });

  test.beforeEach(async ({ page }) => {
    await mockTikTokLayout(page);
    await mockTikTokComments(page);
    await mockSession(page);
  });

  test('keeps the buttons on one line when closed and shows square icons when open', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/reader');
    const copy = page.getByRole('button', { name: 'Скопировать ссылку' });
    const show = page.getByRole('button', { name: 'Показать комментарии' });
    const copyBox = await measureBox(copy);
    const showBox = await measureBox(show);
    expect([copyBox.width, copyBox.height, showBox.height]).toEqual([40, 40, 40]);
    expect(showBox.y).toBe(copyBox.y);
    await copy.click();
    await expect(page.getByRole('status').filter({ hasText: 'Скопировано' })).toHaveCount(1);
    expect((await measureBox(copy)).width).toBe(copyBox.width);

    await show.focus();
    await page.keyboard.press('Enter');
    const hide = page.getByRole('button', { name: 'Скрыть комментарии' });
    await expect(hide).toBeFocused();
    for (const button of [copy, hide]) {
      const box = await measureBox(button);
      expect([box.width, box.height]).toEqual([40, 40]);
    }
    await page.keyboard.press('Escape');
    await expect(show).toBeFocused();
  });
});

test.describe('TikTok video on a computer', () => {
  test.beforeEach(async ({ page }) => {
    await mockTikTokLayout(page);
    await mockSession(page);
  });

  for (const locale of ['ru-RU', 'en-US']) {
    test.describe(locale, () => {
      test.use({ locale });

      for (const [width, height] of [[1366, 844], [1920, 1080], [1024, 768], [800, 600]] as const) {
        test(`starts at the left edge of the decision buttons at ${width}x${height}`, async ({ page }) => {
          await page.setViewportSize({ width, height });
          await page.goto('/reader?view=review');
          const video = await measureBox(page.locator('.reader-card__preview--tiktok'));
          const actions = await measureBox(page.locator('.reader__actions'));
          expect(Math.abs(video.x - actions.x)).toBeLessThan(1);
          expect(video.height).toBeCloseTo(height - 220, 0);
          expect(video.width).toBeCloseTo((height - 220) * 9 / 16, 0);
          expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
        });
      }
    });
  }

  test('stacks the buttons when they do not fit on one line', async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 720 });
    await page.goto('/reader?view=review');
    const copy = await measureBox(page.locator('.tiktok-comments__copy-link'));
    const toggle = await measureBox(page.locator('.tiktok-comments__toggle'));
    const actions = await measureBox(page.locator('.reader__actions'));
    expect(toggle.x).toBe(copy.x);
    expect(toggle.y).toBeGreaterThanOrEqual(copy.y + copy.height);
    expect(toggle.x + toggle.width).toBeLessThanOrEqual(actions.x + actions.width);
  });

  test('shows the whole focus ring while long comments scroll inside the panel', async ({ page }) => {
    await mockTikTokComments(page, Array.from({ length: 30 }, (_, index) => ({
      id: String(index), text: `Comment ${index}`, author: 'Viewer', username: 'viewer', avatarUrl: null,
    })));
    await page.setViewportSize({ width: 1366, height: 844 });
    await page.goto('/reader?view=review');
    const copy = page.locator('.tiktok-comments__copy-link');
    const toggle = page.locator('.tiktok-comments__toggle');

    const expectWholeRing = async (button: typeof copy) => {
      await button.focus();
      const ring = await button.evaluate((element) => {
        const style = getComputedStyle(element);
        const reach = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
        const box = element.getBoundingClientRect();
        const clippedBy: string[] = [];
        for (let parent = element.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
          const edge = parent.getBoundingClientRect();
          const isCut = box.left - reach < edge.left || box.right + reach > edge.right
            || box.top - reach < edge.top || box.bottom + reach > edge.bottom;
          if (isCut && getComputedStyle(parent).overflow !== 'visible') clippedBy.push(parent.className);
        }
        return { outline: style.outlineStyle, reach, clippedBy };
      });
      expect(ring).toEqual({ outline: 'solid', reach: 4, clippedBy: [] });
    };

    await page.keyboard.press('Tab');
    await expectWholeRing(copy);
    await expectWholeRing(toggle);
    await page.keyboard.press('Enter');
    const list = page.locator('.tiktok-comments__list');
    await expect(list).toBeVisible();
    await expectWholeRing(copy);
    await expectWholeRing(toggle);

    const panel = await measureBox(page.locator('.tiktok-comments'));
    const listBox = await measureBox(list);
    expect(listBox.y + listBox.height).toBeLessThanOrEqual(panel.y + panel.height + 1);
    expect(await list.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);
  });
});
