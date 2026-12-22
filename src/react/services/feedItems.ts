import type { SessionUser, FeedItem } from '../types';
import { ItemCursorExpiredError, type ItemSnapshot } from '../domain/itemSync';
import { getObjectProperty } from '../unknownObject';
import { ApiError, itemsEndpoint, requestJson, requireSessionUser } from './apiClient';
import { parseItemChangesPage, parseItemsSyncPage } from './feedSchemas';

const ITEMS_PAGE_SIZE = 100;
const ITEMS_REQUEST_TIMEOUT_MS = 100_000;

async function cursorRequestError(status: number, response: Response): Promise<Error> {
  if (status === 410) {
    const body: unknown = await response.json().catch((error: unknown) => {
      if (!(error instanceof SyntaxError)) throw error;
    });
    if (getObjectProperty(body, 'code') === 'cursor_expired') return new ItemCursorExpiredError();
  }
  return new ApiError(`Request failed with ${status}`, status);
}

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
    }, {
      timeoutMs: ITEMS_REQUEST_TIMEOUT_MS,
      ...(pageCursor ? { createHttpError: cursorRequestError } : {}),
    });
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
  }, { timeoutMs: ITEMS_REQUEST_TIMEOUT_MS, createHttpError: cursorRequestError });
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
  try {
    return (await syncFeedItems(user, signal, onProgress, initialPageSize, limit)).items;
  } catch (error) {
    signal?.throwIfAborted();
    if (!(error instanceof ItemCursorExpiredError)) throw error;
    // Live tracks offsets in the previous buffer. Return a complete replacement.
    return (await syncFeedItems(user, signal, undefined, initialPageSize, limit)).items;
  }
}
