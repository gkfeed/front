import type { Page } from '@playwright/test';

import type { OpenGraphPreview } from '../shared/previewContracts';
type FeedItemResponse = {
  id: number;
  feed_id: number;
  link: string;
  title: string;
  text: string;
};

export async function mockItemSnapshot(page: Page, items: FeedItemResponse[], syncCursor = 'sync') {
  await page.route('**/api/v2/items/sync?**', (route) => route.fulfill({
    json: { items, next_cursor: '', has_more: false, sync_cursor: syncCursor },
  }));
}

export async function mockSolidImage(page: Page, url: string, width: number, height: number, color: string) {
  await page.route(url, (route) => route.fulfill({
    contentType: 'image/svg+xml',
    body: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="${color}"/></svg>`,
  }));
}

export async function mockNoItemChanges(page: Page) {
  await page.route('**/api/v2/items/changes?**', (route) => route.fulfill({
    json: { upserted: [], deleted_ids: [], next_cursor: 'sync', has_more: false },
  }));
}

export async function mockOpenGraphPreview(page: Page, preview: Pick<OpenGraphPreview, 'url'> & Partial<OpenGraphPreview>) {
  await page.route('**/bff/open-graph?**', (route) => route.fulfill({
    json: {
      title: null,
      description: null,
      image: null,
      video: null,
      siteName: null,
      type: null,
      providerData: null,
      ...preview,
    } satisfies OpenGraphPreview,
  }));
}
