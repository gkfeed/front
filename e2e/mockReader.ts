import type { BrowserContext, Locator, Page } from '@playwright/test';

import { makeOpenGraphPreview } from '../dev/previewTestFixtures';
import type { OpenGraphPreview } from '../shared/previewContracts';
import type { TikTokCommentsPreview } from '../shared/tiktokContracts';

type RouteTarget = Page | BrowserContext;

type FeedItemResponse = {
  id: number;
  feed_id: number;
  link: string;
  title: string;
  text: string;
};

export async function mockItemSnapshot(target: RouteTarget, items: FeedItemResponse[], syncCursor = 'sync') {
  await target.route('**/api/v2/items/sync?**', (route) => route.fulfill({
    json: { items, next_cursor: '', has_more: false, sync_cursor: syncCursor },
  }));
}

export async function mockItemWithPreview(
  page: Page,
  item: Omit<FeedItemResponse, 'text'> & { text?: string },
  preview: Partial<OpenGraphPreview>,
) {
  await mockItemSnapshot(page, [{ text: '', ...item }]);
  await mockOpenGraphPreview(page, { url: item.link, title: item.title, ...preview });
}

export async function mockSolidImage(page: Page, url: string, width: number, height: number, color: string) {
  await page.route(url, (route) => route.fulfill({
    contentType: 'image/svg+xml',
    body: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="${color}"/></svg>`,
  }));
}

export async function mockNoItemChanges(target: RouteTarget, nextCursor = 'sync') {
  await target.route('**/api/v2/items/changes?**', (route) => route.fulfill({
    json: { upserted: [], deleted_ids: [], next_cursor: nextCursor, has_more: false },
  }));
}

export async function mockOpenGraphPreview(target: RouteTarget, preview: Pick<OpenGraphPreview, 'url'> & Partial<OpenGraphPreview>) {
  await target.route('**/bff/open-graph?**', (route) => route.fulfill({ json: makeOpenGraphPreview(preview) }));
}

export async function mockTikTokComments(page: Page, comments: TikTokCommentsPreview['comments'] = []) {
  await page.route('**/bff/tiktok-comments?**', (route) => route.fulfill({
    json: {
      comments,
      description: null,
      creatorName: null,
      creatorAvatarUrl: null,
    } satisfies TikTokCommentsPreview,
  }));
}

export async function mockTikTokLayout(page: Page) {
  await page.route('**/api/v1/list', (route) => route.fulfill({ json: [] }));
  await mockItemSnapshot(page, [{
    id: 20,
    feed_id: 4,
    link: 'https://www.tiktok.com/@creator/video/123',
    title: 'Short video',
    text: '',
  }]);
  await page.route('https://www.tiktok.com/player/**', (route) => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><title>TikTok player</title>',
  }));
  await mockTikTokComments(page);
}

export async function measureBox(locator: Locator) {
  const bounds = await locator.boundingBox();
  if (!bounds) throw new Error(`Cannot measure an invisible element: ${locator}`);
  return bounds;
}
