import type { SessionUser, FeedItem } from '../../types';
import type { FeedItemsPort, FeedItemsCachePort } from '../featurePorts';
import { createSnapshotProgress } from './snapshotProgress';
import type { ItemSnapshot } from '../../domain/itemSync';

const INITIAL_PAGE_SIZE = 10;

export type LoadFeedItemsOptions = {
  bypassCache?: boolean;
  signal?: AbortSignal;
  onCached?: (items: FeedItem[]) => void;
  onProgress?: (items: FeedItem[], isSnapshotComplete?: boolean) => boolean | void;
};

const NO_FEED_ITEMS_CACHE: FeedItemsCachePort = {
  read: async () => undefined,
  write: async () => undefined,
  delete: async () => undefined,
};

export function createFeedItemsLoader(
  feedPort: FeedItemsPort,
  cachePort: FeedItemsCachePort = NO_FEED_ITEMS_CACHE,
) {
  const cacheRevisions = new Map<string, number>();
  const cacheOperations = new Map<string, Promise<void>>();
  const snapshots = new Map<string, ItemSnapshot>();

  function queueCacheOperation(username: string, operation: () => Promise<void>): Promise<void> {
    const previous = cacheOperations.get(username);
    const pending = (previous ? previous.then(operation) : Promise.resolve().then(operation))
      .catch(() => undefined);
    cacheOperations.set(username, pending);
    void pending.then(() => {
      if (cacheOperations.get(username) === pending) cacheOperations.delete(username);
    });
    return pending;
  }

  async function load(
    user: SessionUser | null,
    { bypassCache = false, signal, onCached, onProgress }: LoadFeedItemsOptions = {},
  ): Promise<FeedItem[]> {
    const username = user?.name;
    const revision = username ? getCacheRevision(username) : 0;
    let current = username ? snapshots.get(username) : undefined;

    if (username && !current) {
      await cacheOperations.get(username);
      const cached = await cachePort.read(username);
      if (!signal?.aborted && getCacheRevision(username) === revision && cached) {
        if (!bypassCache) onCached?.(cached.items);
        if (cached.cursor) current = { items: cached.items, cursor: cached.cursor };
      }
    } else if (current && !bypassCache) {
      onCached?.(current.items);
    }

    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

    if (current) {
      try {
        return (await drainChanges(current)).items;
      } catch (error) {
        if (!isInvalidCursor(error)) throw error;
        // Cursors can expire when the API secret changes.
      }
    }

    return fullSync(true);

    async function fullSync(retryInvalidCursor: boolean): Promise<FeedItem[]> {
      const progress = onProgress && createSnapshotProgress(onProgress);
      const initial = await feedPort.syncFeedItems(user, signal, progress?.observe, INITIAL_PAGE_SIZE)
        .finally(() => {
          if (!signal?.aborted) progress?.flush();
        });
      signal?.throwIfAborted();
      if (!initial.cursor) return initial.items;
      await commitSnapshot(initial);
      try {
        return (await drainChanges(initial)).items;
      } catch (error) {
        if (retryInvalidCursor && isInvalidCursor(error)) return fullSync(false);
        throw error;
      }
    }

    async function commitSnapshot(snapshot: ItemSnapshot, changes?: { upserted: FeedItem[]; deletedIds: number[] }): Promise<void> {
      if (!username || getCacheRevision(username) !== revision) return;
      await queueCacheOperation(username, () => changes && cachePort.applyChanges
        ? cachePort.applyChanges(username, changes.upserted, changes.deletedIds, snapshot.cursor)
        : cachePort.write(username, snapshot));
      if (getCacheRevision(username) === revision) snapshots.set(username, snapshot);
    }

    async function drainChanges(start: ItemSnapshot): Promise<ItemSnapshot> {
      let snapshot = start;
      const seenCursors = new Set<string>();
      while (true) {
        const page = await feedPort.getFeedItemChanges(user, snapshot.cursor, signal);
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        // An unchanged cursor with no changes needs no IndexedDB rewrite.
        // In particular, rewriting a snapshot clones every embedded image.
        if (page.upserted.length === 0 && page.deletedIds.length === 0 && !page.hasMore
          && (page.nextCursor === snapshot.cursor || cachePort.updateCursor)) {
          if (page.nextCursor !== snapshot.cursor) {
            if (username && getCacheRevision(username) === revision && cachePort.updateCursor) {
              await queueCacheOperation(username, () => cachePort.updateCursor!(username, page.nextCursor));
            }
            snapshot = { ...snapshot, cursor: page.nextCursor };
          }
          if (username && getCacheRevision(username) === revision) snapshots.set(username, snapshot);
          onProgress?.(snapshot.items, true);
          signal?.throwIfAborted();
          return snapshot;
        }
        const itemsById = new Map(snapshot.items.map((item) => [item.id, item]));
        page.upserted.forEach((item) => itemsById.set(item.id, item));
        page.deletedIds.forEach((id) => itemsById.delete(id));
        snapshot = {
          items: [...itemsById.values()].sort((left, right) => right.id - left.id),
          cursor: page.nextCursor,
        };
        await commitSnapshot(snapshot, { upserted: page.upserted, deletedIds: page.deletedIds });
        signal?.throwIfAborted();
        // A change page updates a full baseline, even while more changes remain.
        const shouldContinue = onProgress?.(snapshot.items, true);
        signal?.throwIfAborted();
        if (shouldContinue === false) return snapshot;
        if (!page.hasMore) return snapshot;
        if (seenCursors.has(page.nextCursor)) throw new Error('Invalid API response');
        seenCursors.add(page.nextCursor);
      }
    }
  }

  function invalidate(user: SessionUser | null): void {
    const username = user?.name;
    if (!username) return;
    cacheRevisions.set(username, getCacheRevision(username) + 1);
    snapshots.delete(username);
    void queueCacheOperation(username, () => cachePort.delete(username));
  }

  function remove(user: SessionUser | null, id: number): void {
    const username = user?.name;
    if (!username) return;
    const current = snapshots.get(username);
    if (!current) {
      invalidate(user);
      return;
    }
    cacheRevisions.set(username, getCacheRevision(username) + 1);
    const updated = { ...current, items: current.items.filter((item) => item.id !== id) };
    snapshots.set(username, updated);
    void queueCacheOperation(username, () => cachePort.removeItem
      ? cachePort.removeItem(username, id)
      : cachePort.write(username, updated));
  }

  return { invalidate, load, remove };

  function getCacheRevision(username: string): number {
    return cacheRevisions.get(username) ?? 0;
  }
}

function isInvalidCursor(error: unknown): boolean {
  return typeof error === 'object' && error !== null
    && 'status' in error && error.status === 400;
}
