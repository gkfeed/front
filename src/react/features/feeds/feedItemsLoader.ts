import type { SessionUser, FeedItem } from '../../types';
import type { FeedItemsPort, FeedItemsCachePort } from '../featurePorts';
import { createSnapshotProgress } from './snapshotProgress';
import { isFeedErrorLink } from '../../domain/feedItemUrls';
import { ItemCursorExpiredError, type ItemChangesPage, type ItemSnapshot } from '../../domain/itemSync';

const INITIAL_PAGE_SIZE = 10;

export type LoadFeedItemsOptions = {
  bypassCache?: boolean;
  signal?: AbortSignal;
  onCached?: (items: FeedItem[]) => void;
  onProgress?: (items: FeedItem[], isSnapshotComplete?: boolean) => boolean | void;
};

const NO_FEED_ITEMS_CACHE: FeedItemsCachePort = {
  read: async () => undefined,
  write: async () => false,
  delete: async () => false,
};

export function createFeedItemsLoader(
  feedPort: FeedItemsPort,
  cachePort: FeedItemsCachePort = NO_FEED_ITEMS_CACHE,
) {
  const cacheRevisions = new Map<string, number>();
  const cacheOperations = new Map<string, Promise<void>>();
  const snapshots = new Map<string, ItemSnapshot>();

  // A delta is safe only when every preceding write reached disk. Keep serving
  // memory while storage is unavailable and repair the baseline on the next write.
  const needsSnapshot = new Set<string>();

  function queueCacheOperation(username: string, operation: () => Promise<boolean>): Promise<void> {
    const previous = cacheOperations.get(username);
    const pending = (previous ? previous.then(operation) : Promise.resolve().then(operation))
      .catch(() => false)
      .then((saved) => {
        if (saved) needsSnapshot.delete(username);
        else needsSnapshot.add(username);
      });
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
    let isOutdated = false;

    if (username && !current) {
      await cacheOperations.get(username);
      const cached = await cachePort.read(username);
      if (!signal?.aborted && getCacheRevision(username) === revision && cached) {
        if (cached.cursor) {
          current = { items: cached.items, cursor: cached.cursor };
          snapshots.set(username, current);
          // Caches saved before failure dates existed never receive them through changes.
          isOutdated = cached.items.some((item) => isFeedErrorLink(item.link) && !item.failedAt);
        }
        if (!bypassCache) onCached?.(cached.items);
      }
    } else if (current && !bypassCache) {
      onCached?.(current.items);
    }

    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

    try {
      if (!current) {
        const progress = onProgress && createSnapshotProgress(onProgress);
        current = await feedPort.syncFeedItems(user, signal, progress?.observe, INITIAL_PAGE_SIZE)
          .finally(() => {
            if (!signal?.aborted) progress?.flush();
          });
        signal?.throwIfAborted();
        await commitSnapshot(current);
      }
      if (!isOutdated) return (await drainChanges(current)).items;
    } catch (error) {
      signal?.throwIfAborted();
      // Keep supporting legacy 400 responses from changes after secret rotation.
      if (!(error instanceof ItemCursorExpiredError) && !(current && isInvalidCursor(error))) throw error;
    }

    // One restart per load. Keep the old baseline visible and durable until
    // both the replacement and all changes since its first page are complete.
    const initial = await feedPort.syncFeedItems(user, signal, undefined, INITIAL_PAGE_SIZE);
    signal?.throwIfAborted();
    const replacement = await drainChanges(initial, true);
    await commitSnapshot(replacement);
    signal?.throwIfAborted();
    if (username && getCacheRevision(username) !== revision) {
      const updated = snapshots.get(username);
      // An invalidation is not evidence that the user's feed is empty.
      if (!updated) throw new Error('Item cache invalidated during recovery');
      return updated.items;
    }
    onProgress?.(replacement.items, true);
    return replacement.items;

    async function commitSnapshot(snapshot: ItemSnapshot, delta?: () => Promise<boolean>): Promise<void> {
      if (!username || getCacheRevision(username) !== revision) return;
      await queueCacheOperation(username, () => delta && !needsSnapshot.has(username)
        ? delta()
        : cachePort.write(username, snapshot));
      if (getCacheRevision(username) === revision) snapshots.set(username, snapshot);
    }

    async function drainChanges(start: ItemSnapshot, staging = false): Promise<ItemSnapshot> {
      let snapshot = start;
      const seenCursors = new Set([start.cursor]);
      while (true) {
        const page = await feedPort.getFeedItemChanges(user, snapshot.cursor, signal);
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        if (page.hasMore && seenCursors.has(page.nextCursor)) throw new Error('Invalid API response');
        seenCursors.add(page.nextCursor);
        if (staging) {
          snapshot = applyPage(snapshot, page);
          if (!page.hasMore) return snapshot;
          continue;
        }
        // An unchanged cursor with no changes needs no IndexedDB rewrite.
        // In particular, rewriting a snapshot clones every embedded image.
        if (page.upserted.length === 0 && page.deletedIds.length === 0 && !page.hasMore
          && (page.nextCursor === snapshot.cursor || cachePort.updateCursor)) {
          if (page.nextCursor !== snapshot.cursor) {
            snapshot = { ...snapshot, cursor: page.nextCursor };
            const updateCursor = cachePort.updateCursor;
            await commitSnapshot(snapshot, username && updateCursor
              ? () => updateCursor(username, page.nextCursor) : undefined);
          }
          if (username && getCacheRevision(username) === revision) snapshots.set(username, snapshot);
          onProgress?.(snapshot.items, true);
          signal?.throwIfAborted();
          return snapshot;
        }
        snapshot = applyPage(snapshot, page);
        const applyChanges = cachePort.applyChanges;
        await commitSnapshot(snapshot, username && applyChanges
          ? () => applyChanges(username, page.upserted, page.deletedIds, page.nextCursor) : undefined);
        signal?.throwIfAborted();
        // A change page updates a full baseline, even while more changes remain.
        const shouldContinue = onProgress?.(snapshot.items, true);
        signal?.throwIfAborted();
        if (shouldContinue === false) return snapshot;
        if (!page.hasMore) return snapshot;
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
    void queueCacheOperation(username, () => cachePort.removeItem && !needsSnapshot.has(username)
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

function applyPage(snapshot: ItemSnapshot, page: ItemChangesPage): ItemSnapshot {
  if (!page.upserted.length && !page.deletedIds.length) {
    return { items: snapshot.items, cursor: page.nextCursor };
  }
  const itemsById = new Map(snapshot.items.map((item) => [item.id, item]));
  page.upserted.forEach((item) => itemsById.set(item.id, item));
  page.deletedIds.forEach((id) => itemsById.delete(id));
  return {
    items: [...itemsById.values()].sort((left, right) => right.id - left.id),
    cursor: page.nextCursor,
  };
}
