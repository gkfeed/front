import { getObjectProperty } from '../unknownObject';
import type { ReviewProgress } from './reviewSession';
import type { ReaderItemOrder } from '../state/readerItemOrder';

const REVIEW_STATE_STORAGE_PREFIX = 'gkfeed.reader-review.v1';

export function getReviewStateStorageKey(username: string): string {
  return `${REVIEW_STATE_STORAGE_PREFIX}.${encodeURIComponent(username)}`;
}

type StoredReviewState = {
  restoredProgress: ReviewProgress | null;
  restoredItemOrder: ReaderItemOrder | null;
};

const EMPTY_REVIEW_STATE: StoredReviewState = { restoredProgress: null, restoredItemOrder: null };

export function readReviewState(storageKey: string | null): StoredReviewState {
  const storage = getReviewStorage();
  if (!storageKey || !storage) return EMPTY_REVIEW_STATE;

  try {
    const saved: unknown = JSON.parse(storage.getItem(storageKey) ?? 'null');
    if (getObjectProperty(saved, 'version') !== 1) return EMPTY_REVIEW_STATE;
    const order = getObjectProperty(saved, 'itemOrder');
    return {
      restoredItemOrder: order === 'asc' || order === 'desc' ? order : null,
      restoredProgress: parseProgress(saved),
    };
  } catch {
    return EMPTY_REVIEW_STATE;
  }
}

function parseProgress(saved: unknown): ReviewProgress | null {
  const pendingIds = parseIds(getObjectProperty(saved, 'pendingIds'));
  const revisitIds = parseIds(getObjectProperty(saved, 'revisitIds'));
  const keptIds = parseIds(getObjectProperty(saved, 'keptItemIds'));
  if (!pendingIds || !revisitIds || !keptIds) return null;

  const keptItemIds = new Set(keptIds);
  const keptFeedIds = getObjectProperty(saved, 'keptFeedIds');
  return {
    pendingIds: pendingIds.filter((id) => !keptItemIds.has(id)),
    revisitIds: revisitIds.filter((id) => keptItemIds.has(id)),
    keptItemIds,
    ...(keptFeedIds === undefined ? {} : {
      keptFeedIds: new Set((parseIds(keptFeedIds) ?? []).filter((id) => id > 0)),
    }),
  };
}

export function writeReviewState(storageKey: string | null, state: ReviewProgress, itemOrder?: ReaderItemOrder): void {
  const storage = getReviewStorage();
  if (!storageKey || !storage) return;

  try {
    storage.setItem(storageKey, JSON.stringify({
      version: 1,
      itemOrder,
      pendingIds: state.pendingIds,
      revisitIds: state.revisitIds,
      keptItemIds: [...state.keptItemIds],
      ...(state.keptFeedIds ? { keptFeedIds: [...state.keptFeedIds] } : {}),
    }));
  } catch {
    // Keep the current review session usable if storage is unavailable.
  }
}

function parseIds(value: unknown): number[] | null {
  if (!Array.isArray(value)) return null;
  return [...new Set(value.filter(isSafeId))];
}

function isSafeId(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value);
}

function getReviewStorage(): Storage | null {
  if (typeof window === 'undefined') return null;

  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
