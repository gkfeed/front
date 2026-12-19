import { isNsfwLink } from '../domain/nsfw';
import { isTikTokFeedItem } from '../domain/feedItemProviderPresentation';
import type { NsfwMode } from '../domain/feedItemCardContracts';
import { orderFeedItems, type FeedPriorities } from '../state/feedPriority';
import type { ReaderItemOrder } from '../state/readerItemOrder';
import type { FeedItem } from '../types';

export type ReviewProgress = {
  pendingIds: number[];
  revisitIds: number[];
  keptItemIds: Set<number>;
  keptFeedIds?: Set<number>;
};

export type ReviewPresentation = {
  itemOrder: ReaderItemOrder;
  nsfwMode: NsfwMode;
  hideTikTokItems: boolean;
  feedPriorities: FeedPriorities;
  interleaveFeeds?: boolean;
  priorityItemIds?: ReadonlySet<number>;
};

export type FeedItemDeletion = {
  itemId: number;
  title: string;
  operationId: number;
  attempt: 1 | 2;
  status: 'pending' | 'failed' | 'deleted';
};

export type ReviewSessionState = {
  storageKey: string | null | undefined;
  snapshot: FeedItem[] | undefined;
  isSyncComplete: boolean;
  presentation: ReviewPresentation;
  items: FeedItem[] | undefined;
  currentItem: FeedItem | undefined;
  reviewableIds: number[];
  visibleItemIds: Set<number>;
  progress: ReviewProgress;
  deletions: FeedItemDeletion[];
  nextDeletionOperationId: number;
  hasProgress: boolean;
  progressToPersist: ReviewProgress | null;
  reorderRestoredProgress: boolean;
  restoredSession: boolean;
};

export type ReviewSessionEvent =
  | { type: 'sessionChanged'; storageKey: string | null; restoredProgress: ReviewProgress | null; restoredItemOrder?: ReaderItemOrder | null }
  | { type: 'snapshotChanged'; items: FeedItem[] | undefined; isComplete: boolean }
  | { type: 'syncFailed' }
  | { type: 'presentationChanged'; presentation: ReviewPresentation }
  | { type: 'keep'; id: number }
  | { type: 'keepFeed'; id: number; feedId: number }
  | { type: 'remove'; id: number }
  | { type: 'delete'; id: number; title: string; quick?: boolean }
  | { type: 'deletionSucceeded'; id: number; operationId: number }
  | { type: 'deletionFailed'; id: number; operationId: number }
  | { type: 'recoverDeletion'; id: number }
  | { type: 'reset' }
  | { type: 'persistenceCompleted'; progress: ReviewProgress };

export function createReviewSessionState(presentation: ReviewPresentation): ReviewSessionState {
  return {
    storageKey: undefined,
    snapshot: undefined,
    isSyncComplete: false,
    presentation,
    items: undefined,
    currentItem: undefined,
    reviewableIds: [],
    visibleItemIds: new Set(),
    progress: createProgress([]),
    deletions: [],
    nextDeletionOperationId: 1,
    hasProgress: false,
    progressToPersist: null,
    reorderRestoredProgress: false,
    restoredSession: false,
  };
}

export function reviewSessionReducer(
  state: ReviewSessionState,
  event: ReviewSessionEvent,
): ReviewSessionState {
  let next = reduceReviewSession(state, event);
  if (next === state) return state;

  if (event.type === 'delete' && state.currentItem?.id === event.id) {
    next = selectAfterDelete(next, state.currentItem.feedId, event.quick ?? false);
  } else {
    next = continueUrgentFeed(state, next, event);
  }

  // Wait for the first snapshot before applying a changed order to a saved queue.
  if (next.reorderRestoredProgress) return { ...next, currentItem: undefined };

  // Keep the rendered card as the target of Keep and Delete across background updates.
  if (state.currentItem && preservesCurrentItem(state, event)) return next;

  const nextId = getQueuedReviewIds(next)[0];
  return { ...next, currentItem: next.items?.find(({ id }) => id === nextId) };
}

function selectAfterDelete(state: ReviewSessionState, feedId: number, quick: boolean): ReviewSessionState {
  const active = new Set(getQueuedReviewIds(state));
  // Items are already ranked. Stay within the active round and fall back to
  // its normal order if no card matches the requested source change.
  const next = state.items?.find((item) => active.has(item.id) && (item.feedId === feedId) === quick);
  if (!next) return state;
  const key = state.progress.pendingIds.includes(next.id) ? 'pendingIds' : 'revisitIds';
  return updateProgress(state, { ...state.progress, [key]: pinQueuedItem(state.progress[key], next.id) });
}

// Priority scores can change after each decision. Finish the current live
// source before switching to a source whose score has just overtaken it.
function continueUrgentFeed(
  previous: ReviewSessionState,
  next: ReviewSessionState,
  event: ReviewSessionEvent,
): ReviewSessionState {
  const current = previous.currentItem;
  if (!current || !next.presentation.priorityItemIds?.has(current.id)
    || event.type === 'sessionChanged' || event.type === 'reset' || event.type === 'recoverDeletion'
    || (event.type === 'presentationChanged' && event.presentation.itemOrder !== previous.presentation.itemOrder)) {
    return next;
  }
  const queueKey = previous.progress.pendingIds.includes(current.id) ? 'pendingIds' : 'revisitIds';
  const queue = next.progress[queueKey];
  const sameFeedIds = new Set(next.items?.filter((item) => item.feedId === current.feedId
    && next.presentation.priorityItemIds?.has(item.id)).map(({ id }) => id));
  const grouped = [...queue.filter((id) => sameFeedIds.has(id)), ...queue.filter((id) => !sameFeedIds.has(id))];
  if (grouped.every((id, index) => id === queue[index])) return next;
  const progress = { ...next.progress, [queueKey]: grouped };
  return { ...next, progress, progressToPersist: next.hasProgress ? progress : null };
}

function preservesCurrentItem(state: ReviewSessionState, event: ReviewSessionEvent): boolean {
  switch (event.type) {
    case 'sessionChanged':
    case 'reset':
    case 'recoverDeletion':
      return false;
    case 'keep':
    case 'keepFeed':
    case 'remove':
    case 'delete':
      return event.id !== state.currentItem?.id;
    case 'presentationChanged':
      return event.presentation.itemOrder === state.presentation.itemOrder
        && !!state.currentItem && isItemVisible(state.currentItem, event.presentation);
    case 'snapshotChanged':
    case 'syncFailed':
    case 'deletionSucceeded':
    case 'deletionFailed':
    case 'persistenceCompleted':
      return true;
  }
}

function reduceReviewSession(
  state: ReviewSessionState,
  event: ReviewSessionEvent,
): ReviewSessionState {
  switch (event.type) {
    case 'sessionChanged': {
      if (event.storageKey === state.storageKey) return state;
      const initial = createReviewSessionState(state.presentation);
      return {
        ...initial,
        storageKey: event.storageKey,
        // A previous session may still have deletions in flight.
        nextDeletionOperationId: state.nextDeletionOperationId,
        progress: event.restoredProgress ?? initial.progress,
        hasProgress: event.restoredProgress !== null,
        restoredSession: event.restoredProgress !== null,
        reorderRestoredProgress: event.restoredItemOrder != null
          && event.restoredItemOrder !== state.presentation.itemOrder,
      };
    }
    case 'snapshotChanged':
      return reduceSnapshotChanged(state, event.items, event.isComplete);
    case 'syncFailed':
      if (!state.snapshot) return state;
      return finishSync(
        { ...state, isSyncComplete: false },
        mergePartialProgress(state.progress, state.reviewableIds),
      );
    case 'presentationChanged':
      return reducePresentationChanged(state, event.presentation);
    case 'keep':
      return updateProgress(state, keepItem(state.progress, event.id));
    case 'keepFeed':
      return keepFeed(state, event.id, event.feedId);
    case 'remove':
      return updateProgress(state, removeItem(state.progress, event.id));
    case 'delete':
      return reduceDelete(state, event.id, event.title);
    case 'deletionSucceeded':
      return updateDeletion(state, event.id, event.operationId, (deletion) => ({
        ...deletion,
        status: 'deleted',
      }));
    case 'deletionFailed':
      return updateDeletion(state, event.id, event.operationId, (deletion) => (
        deletion.attempt === 1
          ? { ...deletion, attempt: 2, status: 'pending' }
          : { ...deletion, status: 'failed' }
      ));
    case 'recoverDeletion':
      return reduceRecoverDeletion(state, event.id);
    case 'reset':
      return updateProgress(state, createProgress(state.reviewableIds));
    case 'persistenceCompleted':
      return state.progressToPersist !== event.progress
        ? state
        : { ...state, progressToPersist: null };
  }
}

function finishSync(state: ReviewSessionState, progress: ReviewProgress): ReviewSessionState {
  const ordered = state.reorderRestoredProgress ? reorderProgress(progress, state.reviewableIds) : progress;
  return { ...updateProgress(state, ordered), reorderRestoredProgress: false };
}

type ReviewQueue = Pick<ReviewSessionState, 'progress' | 'visibleItemIds' | 'currentItem'>;

export function getActiveReviewIds(state: ReviewQueue): number[] {
  const queuedIds = getQueuedReviewIds(state);
  const currentId = state.currentItem?.id;
  return currentId === undefined || queuedIds[0] === currentId
    ? queuedIds
    : [currentId, ...queuedIds.filter((id) => id !== currentId)];
}

function getQueuedReviewIds(state: ReviewQueue): number[] {
  const pendingIds = state.progress.pendingIds.filter((id) => state.visibleItemIds.has(id));
  if (pendingIds.length > 0) return pendingIds;
  return state.progress.revisitIds.filter((id) => state.visibleItemIds.has(id));
}

function reduceSnapshotChanged(
  state: ReviewSessionState,
  incomingItems: FeedItem[] | undefined,
  isComplete: boolean,
): ReviewSessionState {
  // A reload starts by clearing the I/O hook. Keep the committed session usable
  // until the replacement snapshot begins to arrive.
  if (incomingItems === undefined) return state;

  const snapshot = isComplete
    ? [...incomingItems]
    : mergePartialSnapshot(state.snapshot, incomingItems);
  const deletions = isComplete
    ? reconcileDeletions(state.deletions, snapshot)
    : state.deletions;
  const next = {
    ...state,
    snapshot,
    deletions,
    isSyncComplete: isComplete,
    ...projectSnapshot(snapshot, state.presentation, deletions),
  };
  if (!state.hasProgress) {
    const progress = createProgress(next.reviewableIds);
    // The first partial page is usable immediately, but isn't persisted yet.
    return isComplete ? finishSync(next, progress) : { ...next, progress, hasProgress: true };
  }

  const grouped = applyKeptFeeds(state.progress, snapshot, deletions);
  if (isComplete) {
    return finishSync(next, reconcileProgress(grouped, next.reviewableIds, state.currentItem?.id));
  }

  // Restored sessions cannot distinguish unseen old cards from new cards
  // until the snapshot completes. Only fresh sessions can append new IDs.
  const progress = state.restoredSession ? grouped : appendNewItems(grouped, state.snapshot, next.reviewableIds);
  return progress === state.progress ? next : updateProgress(next, progress);
}

function appendNewItems(
  progress: ReviewProgress,
  previous: FeedItem[] | undefined,
  reviewableIds: number[],
): ReviewProgress {
  const knownIds = getKnownIds(progress, (previous ?? []).map(({ id }) => id));
  const addedIds = reviewableIds.filter((id) => !knownIds.has(id));
  return addedIds.length ? { ...progress, pendingIds: [...progress.pendingIds, ...addedIds] } : progress;
}

function reducePresentationChanged(
  state: ReviewSessionState,
  presentation: ReviewPresentation,
): ReviewSessionState {
  const orderChanged = presentation.itemOrder !== state.presentation.itemOrder
    || presentation.interleaveFeeds !== state.presentation.interleaveFeeds
    || !setsEqual(presentation.priorityItemIds, state.presentation.priorityItemIds)
    || !prioritiesEqual(presentation.feedPriorities, state.presentation.feedPriorities);
  const projection = projectSnapshot(state.snapshot, presentation, state.deletions);
  if (!orderChanged) return { ...state, presentation, ...projection };

  const progress = reorderProgress(state.progress, projection.reviewableIds);
  return {
    ...state,
    presentation,
    ...projection,
    progress,
    progressToPersist: state.hasProgress ? progress : null,
  };
}

function projectSnapshot(
  snapshot: FeedItem[] | undefined,
  presentation: ReviewPresentation,
  deletions: FeedItemDeletion[],
): Pick<ReviewSessionState, 'items' | 'reviewableIds' | 'visibleItemIds'> {
  if (!snapshot) return { items: undefined, reviewableIds: [], visibleItemIds: new Set() };

  const orderedItems = orderFeedItems(
    snapshot, presentation.itemOrder, presentation.feedPriorities, presentation.interleaveFeeds,
    presentation.priorityItemIds,
  );
  const deletedItemIds = new Set(deletions.map(({ itemId }) => itemId));
  const availableItems = orderedItems.filter((item) => !deletedItemIds.has(item.id));
  const items = availableItems.filter((item) => isItemVisible(item, presentation));
  const availableIds = availableItems.map((item) => item.id);

  return {
    items,
    reviewableIds: availableIds,
    visibleItemIds: new Set(items.map((item) => item.id)),
  };
}

function isItemVisible(item: FeedItem, presentation: ReviewPresentation): boolean {
  return (presentation.nsfwMode !== 'hide' || !isNsfwLink(item.link))
    && (!presentation.hideTikTokItems || !isTikTokFeedItem(item));
}

function reduceDelete(state: ReviewSessionState, id: number, title: string): ReviewSessionState {
  if (state.deletions.some((deletion) => deletion.itemId === id)) return state;

  const deletion: FeedItemDeletion = {
    itemId: id,
    title,
    operationId: state.nextDeletionOperationId,
    attempt: 1,
    status: 'pending',
  };
  // Projection ranks the full snapshot before excluding deletions. Removing
  // one card preserves that order without sorting the feed on every click.
  const visibleItemIds = new Set(state.visibleItemIds);
  visibleItemIds.delete(id);
  return {
    ...updateProgress(state, removeItem(state.progress, id)),
    items: state.items?.filter((item) => item.id !== id),
    reviewableIds: removeId(state.reviewableIds, id),
    visibleItemIds,
    deletions: [...state.deletions, deletion],
    nextDeletionOperationId: state.nextDeletionOperationId + 1,
  };
}

function updateDeletion(
  state: ReviewSessionState,
  id: number,
  operationId: number,
  update: (deletion: FeedItemDeletion) => FeedItemDeletion,
): ReviewSessionState {
  const index = state.deletions.findIndex((deletion) => (
    deletion.itemId === id && deletion.operationId === operationId && deletion.status === 'pending'
  ));
  if (index === -1) return state;
  const deletions = [...state.deletions];
  deletions[index] = update(deletions[index]);
  return { ...state, deletions };
}

function reduceRecoverDeletion(state: ReviewSessionState, id: number): ReviewSessionState {
  const deletion = state.deletions.find((candidate) => candidate.itemId === id);
  if (deletion?.status !== 'failed') return state;

  const deletions = state.deletions.filter((candidate) => candidate !== deletion);
  const progress = removeItem(state.progress, id);
  return {
    ...updateProgress(state, { ...progress, pendingIds: [id, ...progress.pendingIds] }),
    ...projectSnapshot(state.snapshot, state.presentation, deletions),
    deletions,
  };
}

function reconcileDeletions(deletions: FeedItemDeletion[], snapshot: FeedItem[]): FeedItemDeletion[] {
  const serverIds = new Set(snapshot.map(({ id }) => id));
  return deletions.filter((deletion) => deletion.status !== 'failed' && serverIds.has(deletion.itemId));
}

function createProgress(ids: number[]): ReviewProgress {
  return { pendingIds: [...ids], revisitIds: [], keptItemIds: new Set() };
}

function updateProgress(state: ReviewSessionState, progress: ReviewProgress): ReviewSessionState {
  return { ...state, progress, hasProgress: true, progressToPersist: progress };
}

function keepItem(progress: ReviewProgress, id: number): ReviewProgress {
  const isPending = progress.pendingIds.includes(id);
  return {
    ...progress,
    pendingIds: isPending ? removeId(progress.pendingIds, id) : progress.pendingIds,
    revisitIds: isPending
      ? appendId(progress.revisitIds, id)
      : removeId(progress.revisitIds, id),
    keptItemIds: new Set(progress.keptItemIds).add(id),
  };
}

function keepFeed(state: ReviewSessionState, id: number, feedId: number): ReviewSessionState {
  const snapshot = state.snapshot ?? [];
  if (!snapshot.some((item) => item.id === id && item.feedId === feedId)
    && !(state.currentItem?.id === id && state.currentItem.feedId === feedId)) return state;
  const grouped = applyKeptFeeds({
    ...keepItem(state.progress, id),
    keptFeedIds: new Set(state.progress.keptFeedIds).add(feedId),
  }, snapshot, state.deletions);
  const feedItemIds = new Set(snapshot.filter((item) => item.feedId === feedId).map((item) => item.id));
  const otherRevisits = grouped.revisitIds.filter((itemId) => !feedItemIds.has(itemId));
  return updateProgress(state, {
    ...grouped,
    // Revisit the exact item chosen by the user.
    revisitIds: state.progress.pendingIds.includes(id) ? appendId(otherRevisits, id) : otherRevisits,
  });
}

function applyKeptFeeds(
  progress: ReviewProgress,
  snapshot: FeedItem[],
  deletions: FeedItemDeletion[],
): ReviewProgress {
  const keptFeedIds = progress.keptFeedIds;
  if (!keptFeedIds?.size) return progress;
  const deletedIds = new Set(deletions.map(({ itemId }) => itemId));
  const newlyKept = snapshot.filter((item) => keptFeedIds.has(item.feedId)
    && !deletedIds.has(item.id) && !progress.keptItemIds.has(item.id));
  if (newlyKept.length === 0) return progress;
  const keptItemIds = new Set([...progress.keptItemIds, ...newlyKept.map(({ id }) => id)]);
  return {
    ...progress,
    pendingIds: progress.pendingIds.filter((id) => !keptItemIds.has(id)),
    keptItemIds,
  };
}

function removeItem(progress: ReviewProgress, id: number): ReviewProgress {
  const keptItemIds = new Set(progress.keptItemIds);
  keptItemIds.delete(id);
  return {
    ...progress,
    pendingIds: removeId(progress.pendingIds, id),
    revisitIds: removeId(progress.revisitIds, id),
    keptItemIds,
  };
}

function mergePartialProgress(progress: ReviewProgress, orderedIds: number[]): ReviewProgress {
  // Missing cards may be on pages that failed to load. Keep their decisions
  // until a complete snapshot confirms which cards are still available.
  return reconcileProgress(progress, [...getKnownIds(progress, orderedIds)]);
}

function getKnownIds(progress: ReviewProgress, orderedIds: number[]): Set<number> {
  return new Set([
    ...orderedIds,
    ...progress.pendingIds,
    ...progress.revisitIds,
    ...progress.keptItemIds,
  ]);
}

function reconcileProgress(
  progress: ReviewProgress,
  orderedIds: number[],
  currentId?: number,
): ReviewProgress {
  const availableIds = new Set(orderedIds);
  const activeId = currentId ?? progress.pendingIds[0] ?? progress.revisitIds[0];
  const keptItemIds = new Set([...progress.keptItemIds].filter((id) => availableIds.has(id)));
  const pendingIds = new Set(progress.pendingIds);
  const revisitIds = new Set(progress.revisitIds);
  const nextPending = orderedIds.filter((id) => (
    pendingIds.has(id) || (!keptItemIds.has(id) && !revisitIds.has(id))
  ));
  const nextRevisit = orderedIds.filter((id) => revisitIds.has(id));
  return {
    ...progress,
    pendingIds: pinQueuedItem(nextPending, activeId),
    revisitIds: pinQueuedItem(nextRevisit, activeId),
    keptItemIds,
  };
}

function pinQueuedItem(ids: number[], id: number | undefined): number[] {
  return id === undefined || ids.indexOf(id) <= 0 ? ids : [id, ...removeId(ids, id)];
}

function reorderProgress(progress: ReviewProgress, orderedIds: number[]): ReviewProgress {
  return {
    ...progress,
    pendingIds: orderKnownIds(progress.pendingIds, orderedIds),
    revisitIds: orderKnownIds(progress.revisitIds, orderedIds),
    keptItemIds: progress.keptItemIds,
  };
}

function orderKnownIds(currentIds: number[], orderedIds: number[]): number[] {
  const currentIdSet = new Set(currentIds);
  const availableIdSet = new Set(orderedIds);
  return [
    ...orderedIds.filter((id) => currentIdSet.has(id)),
    ...currentIds.filter((id) => !availableIdSet.has(id)),
  ];
}

function mergePartialSnapshot(
  currentItems: FeedItem[] | undefined,
  incomingItems: FeedItem[],
): FeedItem[] {
  if (!currentItems) return [...incomingItems];
  const incomingIds = new Set(incomingItems.map((item) => item.id));
  return [...incomingItems, ...currentItems.filter((item) => !incomingIds.has(item.id))];
}

function setsEqual(left?: ReadonlySet<number>, right?: ReadonlySet<number>): boolean {
  return (left?.size ?? 0) === (right?.size ?? 0)
    && [...left ?? []].every((id) => right?.has(id));
}

function prioritiesEqual(left: FeedPriorities, right: FeedPriorities): boolean {
  const leftEntries = Object.entries(left);
  const rightEntries = Object.entries(right);
  return leftEntries.length === rightEntries.length
    && leftEntries.every(([feedId, priority]) => right[Number(feedId)] === priority);
}

function removeId(ids: number[], id: number): number[] {
  return ids.filter((candidate) => candidate !== id);
}

function appendId(ids: number[], id: number): number[] {
  return ids.includes(id) ? ids : [...ids, id];
}
