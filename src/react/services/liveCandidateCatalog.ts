import type { LiveCandidate } from '../domain/liveEvents';
import { openCacheDatabase, readCacheRequest, writeCacheTransaction } from '../platform/indexedDbCache';
import { isCachedFeedItem } from './cachedFeedItem';

const DATABASE_NAME = 'gkfeed-live';
const DATABASE_VERSION = 1;
const STORE_NAME = 'catalogs';

type LiveCandidateCatalog = {
  candidates: LiveCandidate[];
  lastReconciledAt: number | null;
  newestItemId: number | null;
  /** Providers covered by the scan; legacy catalogs require reconciliation. */
  providerIds?: string[];
};

type CatalogRecord = LiveCandidateCatalog & { username: string };

export async function readLiveCandidateCatalog(username: string): Promise<LiveCandidateCatalog | undefined> {
  const database = await openLiveDatabase();
  if (!database) return undefined;
  try {
    const value = await readCacheRequest<unknown>(
      database.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(username),
    );
    return isCatalogRecord(value)
      ? {
        candidates: value.candidates,
        lastReconciledAt: value.lastReconciledAt,
        newestItemId: value.newestItemId,
        providerIds: value.providerIds,
      }
      : undefined;
  } catch {
    return undefined;
  } finally {
    database.close();
  }
}

export async function writeLiveCandidateCatalog(
  username: string,
  catalog: LiveCandidateCatalog,
  signal?: AbortSignal,
): Promise<void> {
  await writeCacheTransaction(await openLiveDatabase(), STORE_NAME, (transaction) => {
    transaction.objectStore(STORE_NAME).put({ username, ...catalog } satisfies CatalogRecord);
  }, signal);
}

export async function pruneLiveCandidateCatalogs(disabledProviderIds: ReadonlySet<string>, signal?: AbortSignal): Promise<void> {
  await writeCacheTransaction(await openLiveDatabase(), STORE_NAME, (transaction) => {
    const request = transaction.objectStore(STORE_NAME).openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      if (isCatalogRecord(cursor.value)) {
        const value = cursor.value;
        const candidates = value.candidates.filter((candidate) => !disabledProviderIds.has(candidate.providerId));
        const providerIds = value.providerIds?.filter((id) => !disabledProviderIds.has(id));
        cursor.update({ ...value, candidates, providerIds });
      }
      cursor.continue();
    };
  }, signal);
}

function openLiveDatabase(): Promise<IDBDatabase | undefined> {
  return openCacheDatabase(DATABASE_NAME, DATABASE_VERSION, (database) => {
    if (!database.objectStoreNames.contains(STORE_NAME)) {
      database.createObjectStore(STORE_NAME, { keyPath: 'username' });
    }
  });
}

function isCatalogRecord(value: unknown): value is CatalogRecord {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Partial<CatalogRecord>;
  return typeof record.username === 'string'
    && (record.lastReconciledAt === null || typeof record.lastReconciledAt === 'number')
    && (record.newestItemId === null || Number.isSafeInteger(record.newestItemId))
    && Array.isArray(record.candidates)
    && (record.providerIds === undefined || (Array.isArray(record.providerIds)
      && record.providerIds.every((id) => typeof id === 'string')))
    && record.candidates.every(isCandidate);
}

function isCandidate(value: unknown): value is LiveCandidate {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<LiveCandidate>;
  return typeof candidate.key === 'string'
    && typeof candidate.providerId === 'string'
    && typeof candidate.eventId === 'string'
    && typeof candidate.deduplicationKey === 'string'
    && Number.isSafeInteger(candidate.feedOrder)
    && isCachedFeedItem(candidate.item);
}
