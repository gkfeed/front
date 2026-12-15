import type { SessionUser, FeedItem } from '../types';
import type { ItemSnapshot } from '../domain/itemSync';
import { itemsEndpoint, requestJson, requireSessionUser } from './apiClient';
import { parseItemChangesPage, parseItemsSyncPage } from './feedSchemas';

const ITEMS_PAGE_SIZE = 100;
const ITEMS_REQUEST_TIMEOUT_MS = 100_000;

/** Borrowed for the duration of the callback. Copy any items retained across pages. */
export type FeedItemsProgress = (items: FeedItem[]) => boolean | void;

export async function syncFeedItems(
  user: SessionUser | null,
  signal?: AbortSignal,
  onProgress?: FeedItemsProgress,
  initialPageSize = ITEMS_PAGE_SIZE,
  limit?: number,
): Promise<ItemSnapshot> {
  if (!Number.isSafeInteger(initialPageSize) || initialPageSize <= 0 || initialPageSize > 500) {
    throw new Error('Invalid initialPageSize');
  }
  requireSessionUser(user);
  const items: FeedItem[] = [];
  const seenCursors = new Set<string>();
  let pageCursor: string | undefined;
  let syncCursor: string | undefined;

  for (;;) {
    const requestedPageSize = pageCursor ? ITEMS_PAGE_SIZE : initialPageSize;
    const pageLimit = limit === undefined
      ? requestedPageSize
      : Math.min(requestedPageSize, limit - items.length);
    const query = new URLSearchParams({ limit: String(pageLimit) });
    if (pageCursor) query.set('cursor', pageCursor);
    const response = await requestJson(itemsEndpoint(`sync?${query}`), {
      ...(signal ? { signal } : {}),
    }, { timeoutMs: ITEMS_REQUEST_TIMEOUT_MS });
    signal?.throwIfAborted();
    const page = parseItemsSyncPage(response);
    syncCursor ??= page.syncCursor;
    items.push(...page.items);
    const shouldContinue = onProgress?.(items);
    signal?.throwIfAborted();
    if (shouldContinue === false) break;
    if (!page.hasMore || (limit !== undefined && items.length >= limit)) break;
    if (!page.nextCursor || seenCursors.has(page.nextCursor)) throw new Error('Invalid API response');
    seenCursors.add(page.nextCursor);
    pageCursor = page.nextCursor;
  }

  if (!syncCursor) throw new Error('Invalid API response');
  return { items: limit === undefined ? items : items.slice(0, limit), cursor: syncCursor };
}

export async function getFeedItemChanges(
  user: SessionUser | null,
  cursor: string,
  signal?: AbortSignal,
) {
  requireSessionUser(user);
  const query = new URLSearchParams({ cursor, limit: String(ITEMS_PAGE_SIZE) });
  const response = await requestJson(itemsEndpoint(`changes?${query}`), {
    ...(signal ? { signal } : {}),
  }, { timeoutMs: ITEMS_REQUEST_TIMEOUT_MS });
  return parseItemChangesPage(response);
}

// Live can stop scanning early. Its partial results never carry a sync cursor.
export async function getFeedItems(
  user: SessionUser | null,
  limit?: number,
  signal?: AbortSignal,
  onProgress?: FeedItemsProgress,
  initialPageSize = ITEMS_PAGE_SIZE,
): Promise<FeedItem[]> {
  if (limit !== undefined && (!Number.isSafeInteger(limit) || limit <= 0)) return [];
  const snapshot = await syncFeedItems(user, signal, onProgress, initialPageSize, limit);
  return snapshot.items;
}
