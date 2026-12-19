export function openCacheDatabase(
  name: string,
  version: number,
  upgrade: (database: IDBDatabase) => void,
): Promise<IDBDatabase | undefined> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(undefined);
  return new Promise((resolve) => {
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(name, version);
    } catch {
      resolve(undefined);
      return;
    }
    let unavailable = false;
    const markUnavailable = () => {
      unavailable = true;
      resolve(undefined);
    };
    request.onupgradeneeded = () => upgrade(request.result);
    request.onerror = markUnavailable;
    request.onblocked = markUnavailable;
    request.onsuccess = () => {
      const database = request.result;
      if (unavailable) {
        database.close();
        return;
      }
      database.onversionchange = () => database.close();
      resolve(database);
    };
  });
}

export function readCacheRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

export async function writeCacheTransaction(
  database: IDBDatabase | undefined,
  stores: string | string[],
  write: (transaction: IDBTransaction) => void,
  signal?: AbortSignal,
): Promise<boolean> {
  if (!database) return false;
  let transaction: IDBTransaction | undefined;
  const abort = () => {
    try { transaction?.abort(); } catch { /* The transaction already completed. */ }
  };
  try {
    if (signal?.aborted) return false;
    transaction = database.transaction(stores, 'readwrite');
    const active = transaction;
    signal?.addEventListener('abort', abort, { once: true });
    await new Promise<void>((resolve, reject) => {
      active.oncomplete = () => resolve();
      active.onabort = () => reject(active.error ?? new Error('IndexedDB transaction aborted'));
      active.onerror = () => reject(active.error ?? new Error('IndexedDB transaction failed'));
      write(active);
    });
    return true;
  } catch {
    // The caches are optional. A failed write must never block the caller.
    abort();
    return false;
  } finally {
    signal?.removeEventListener('abort', abort);
    database.close();
  }
}
