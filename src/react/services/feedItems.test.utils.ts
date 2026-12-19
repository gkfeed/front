import { vi } from 'vitest';

import type { FeedItem } from '../types';
import type { ItemSnapshot, ItemChangesPage } from '../domain/itemSync';
import type { syncFeedItems } from './feedItems';

export function snapshot(items: FeedItem[]): ItemSnapshot {
  return { items, cursor: 'baseline' };
}

export function changes(upserted: FeedItem[] = [], deletedIds: number[] = []): ItemChangesPage {
  return { upserted, deletedIds, nextCursor: 'latest', hasMore: false };
}

export function mockItemSync() {
  return {
    syncFeedItems: vi.fn<typeof syncFeedItems>(),
    getFeedItemChanges: vi.fn(async () => changes()),
  };
}
