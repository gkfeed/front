import { expect, test } from '@playwright/test';
import { mockSession } from './mockSession';
import { mockItemSnapshot, mockNoItemChanges, mockOpenGraphPreview } from './mockReader';

test.beforeEach(async ({ page }) => {
  await mockNoItemChanges(page);
});

test('loads HLS for the reported hockey recording instead of falling back to its poster', async ({ page }) => {
  const post = 'https://vk.com/wall-45277565_394438';
  const embed = 'https://vk.ru/video_ext.php?oid=-45277565&id=456244225&hash=33b5252bdb6e927212';
  const variant = `/bff/vk-video?url=${encodeURIComponent('https://vkvd653.okcdn.ru/expires/123/sig/signed/video/')}`;
  await page.route('**/api/v1/list', (route) => route.fulfill({ json: [] }));
  await mockItemSnapshot(page, [{ id: 1, feed_id: 567, link: post, title: '36 студия', text: 'Вашингтон - Каролина' }]);
  await mockOpenGraphPreview(page, {
    url: post,
    title: '36 студия',
    image: 'https://example.com/hockey.jpg',
    video: embed,
    siteName: 'VK',
    type: 'video.other',
  });
  await page.route('**/bff/vk-video?**', (route) => {
    if (new URL(route.request().url()).searchParams.get('url') === embed) {
      return route.fulfill({
        contentType: 'application/vnd.apple.mpegurl',
        body: `#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1000000,RESOLUTION=1280x720\n${variant}\n`,
      });
    }
    return new Promise(() => {});
  });
  await mockSession(page);

  const variantRequest = page.waitForRequest((request) => request.url().endsWith(variant));
  await page.goto('/reader');
  await variantRequest;
  await expect(page.locator('.reader-card--vk video')).toBeVisible();
  await expect(page.locator('.reader-card--vk video')).toHaveAttribute('poster', 'https://example.com/hockey.jpg');
  await expect(page.locator('.reader-card--vk iframe, .reader-card--vk a img')).toHaveCount(0);
});
