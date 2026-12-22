import { openCacheDatabase, readCacheRequest, writeCacheTransaction } from '../platform/indexedDbCache';
import { isCachedFeedItem } from './cachedFeedItem';
import { readerDiagnostic } from './readerDiagnostics';
import type { FeedItem } from '../types';
import type { CachedFeedItems } from '../domain/itemSync';
import { normalizeShikimoriAnimeUrl, normalizeVkWallPostUrl } from '../../../shared/urlRules';

const DATABASE_NAME = 'gkfeed-cache';
const DATABASE_VERSION = 3;
const STORE_NAME = 'feed-items';
const DELETIONS_STORE_NAME = 'feed-item-deletions';
const UPSERTS_STORE_NAME = 'feed-item-upserts';
const ALL_STORES = [STORE_NAME, DELETIONS_STORE_NAME, UPSERTS_STORE_NAME];

type FeedItemsCacheRecord = {
  username: string;
  savedAt: number;
  items: FeedItem[];
  cursor?: string;
};

export async function readFeedItemsCache(
  username: string,
): Promise<CachedFeedItems | undefined> {
  const database = await openFeedItemsDatabase();
  if (!database) return undefined;

  try {
    const transaction = database.transaction(ALL_STORES, 'readonly');
    const [record, deleted, upserts] = await Promise.all([
      readCacheRequest<unknown>(transaction.objectStore(STORE_NAME).get(username)),
      readCacheRequest<unknown>(transaction.objectStore(DELETIONS_STORE_NAME).get(username)),
      readCacheRequest<unknown[]>(transaction.objectStore(UPSERTS_STORE_NAME).getAll(userItemRange(username))),
    ]);
    if (!isCacheRecord(record)) return undefined;
    const changes = isDeletionRecord(deleted) ? deleted : undefined;
    const deletedIds = new Set(changes?.ids);
    if (!upserts.every(isUpsertRecord)) return undefined;
    const items = new Map(record.items.filter((item) => !deletedIds.has(item.id)).map((item) => [item.id, item]));
    upserts.forEach(({ item }) => { if (!deletedIds.has(item.id)) items.set(item.id, item); });
    const merged = [...items.values()];
    if (upserts.length) merged.sort((a, b) => b.id - a.id);
    const cursor = changes?.cursor ?? record.cursor;
    return {
      items: merged.map((item) => ({ ...item, link: normalizeVkWallPostUrl(normalizeShikimoriAnimeUrl(item.link)) })),
      ...(cursor ? { cursor } : {}),
    };
  } catch {
    return undefined;
  } finally {
    database.close();
  }
}

export async function writeFeedItemsCache(username: string, snapshot: CachedFeedItems): Promise<boolean> {
  return writeCacheTransaction(await openFeedItemsDatabase(), ALL_STORES, (transaction) => {
    if (import.meta.env.DEV) {
      const chars = snapshot.items.reduce((sum, item) => sum + item.text.length, 0);
      readerDiagnostic('cache-snapshot-write', 'unknown', `items=${snapshot.items.length}:chars=${chars}`);
    }
    transaction.objectStore(STORE_NAME).put({
      username,
      savedAt: Date.now(),
      ...snapshot,
    } satisfies FeedItemsCacheRecord);
    clearItemChanges(transaction, username);
  });
}

export async function deleteFeedItemsCache(username: string): Promise<boolean> {
  return writeCacheTransaction(await openFeedItemsDatabase(), ALL_STORES, (transaction) => {
    transaction.objectStore(STORE_NAME).delete(username);
    clearItemChanges(transaction, username);
  });
}

function clearItemChanges(transaction: IDBTransaction, username: string): void {
  transaction.objectStore(DELETIONS_STORE_NAME).delete(username);
  transaction.objectStore(UPSERTS_STORE_NAME).delete(userItemRange(username));
}

/** Record a local deletion without cloning the potentially very large snapshot. */
export async function removeCachedFeedItem(username: string, id: number): Promise<boolean> {
  return writeCacheTransaction(await openFeedItemsDatabase(), [DELETIONS_STORE_NAME, UPSERTS_STORE_NAME], (transaction) => {
    readerDiagnostic('cache-item-delete', id);
    transaction.objectStore(UPSERTS_STORE_NAME).delete([username, id]);
    updateItemChanges(transaction, username, (record) => (
      record.ids.includes(id) ? undefined : { ...record, ids: [...record.ids, id] }
    ));
  });
}

/** Advance an unchanged snapshot's cursor without cloning its items. */
export async function updateCachedFeedCursor(username: string, cursor: string): Promise<boolean> {
  return writeCacheTransaction(await openFeedItemsDatabase(), DELETIONS_STORE_NAME, (transaction) => {
    updateItemChanges(transaction, username, (record) => ({ ...record, cursor }));
  });
}

/** Save changed items, removals and the next cursor in one transaction. */
export async function applyCachedFeedChanges(
  username: string, upserted: FeedItem[], deletedIds: number[], cursor: string,
): Promise<boolean> {
  return writeCacheTransaction(await openFeedItemsDatabase(), [DELETIONS_STORE_NAME, UPSERTS_STORE_NAME], (transaction) => {
    if (import.meta.env.DEV) readerDiagnostic('cache-page-write', 'unknown', `upserts=${upserted.length}:deletes=${deletedIds.length}`);
    const items = transaction.objectStore(UPSERTS_STORE_NAME);
    updateItemChanges(transaction, username, (record) => {
      const deleted = new Set(record.ids);
      for (const item of upserted) {
        deleted.delete(item.id);
        items.put({ username, id: item.id, item });
      }
      for (const id of deletedIds) {
        deleted.add(id);
        items.delete([username, id]);
      }
      return { username, ids: [...deleted], cursor };
    });
  });
}

type ItemChangesRecord = { username: string; ids: number[]; cursor?: string };

function updateItemChanges(
  transaction: IDBTransaction,
  username: string,
  update: (record: ItemChangesRecord) => ItemChangesRecord | undefined,
): void {
  const store = transaction.objectStore(DELETIONS_STORE_NAME);
  const request = store.get(username);
  request.onsuccess = () => {
    const record = isDeletionRecord(request.result) ? request.result : { username, ids: [] };
    const next = update(record);
    if (next) store.put(next);
  };
}

function userItemRange(username: string): IDBKeyRange {
  return IDBKeyRange.bound([username, 0], [username, Number.MAX_SAFE_INTEGER]);
}

function isUpsertRecord(value: unknown): value is { username: string; id: number; item: FeedItem } {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as { username?: unknown; id?: unknown; item?: unknown };
  return typeof record.username === 'string' && isCachedFeedItem(record.item)
    && record.id === record.item.id;
}

function isDeletionRecord(value: unknown): value is ItemChangesRecord {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as { username?: unknown; ids?: unknown; cursor?: unknown };
  return typeof record.username === 'string' && (record.cursor === undefined || (typeof record.cursor === 'string' && record.cursor.length > 0))
    && Array.isArray(record.ids)
    && record.ids.every((id: unknown) => Number.isSafeInteger(id) && (id as number) > 0);
}

function openFeedItemsDatabase(): Promise<IDBDatabase | undefined> {
  return openCacheDatabase(DATABASE_NAME, DATABASE_VERSION, (database) => {
    for (const name of ALL_STORES) {
      if (!database.objectStoreNames.contains(name)) {
        const keyPath = name === UPSERTS_STORE_NAME ? ['username', 'id'] : 'username';
        database.createObjectStore(name, { keyPath });
      }
    }
  });
}

function isCacheRecord(value: unknown): value is FeedItemsCacheRecord {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Partial<FeedItemsCacheRecord>;
  return typeof record.username === 'string'
    && typeof record.savedAt === 'number'
    && Number.isFinite(record.savedAt)
    && (record.cursor === undefined || (typeof record.cursor === 'string' && record.cursor.length > 0))
    && Array.isArray(record.items)
    && record.items.every(isCachedFeedItem);
}
