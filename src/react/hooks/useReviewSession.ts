import { useCallback, useEffect, useMemo, useReducer } from 'react';

import type { FeedItem } from '../types';
import {
  createReviewSessionState,
  getActiveReviewIds,
  reviewSessionReducer,
  type ReviewPresentation,
} from './reviewSession';
import { getReviewStateStorageKey, readReviewItemOrder, readReviewState, writeReviewState } from './reviewStateStorage';

export function useReviewSession({
  loadedItems,
  username,
  isSyncComplete,
  isSnapshotComplete = isSyncComplete,
  isSyncFailed,
  itemOrder,
  nsfwMode,
  hideTikTokItems,
  feedPriorities,
  interleaveFeeds = false,
  priorityItemIds,
}: ReviewPresentation & {
  loadedItems: FeedItem[] | undefined;
  username: string | null;
  isSyncComplete: boolean;
  isSnapshotComplete?: boolean;
  isSyncFailed: boolean;
}) {
  const storageKey = username ? getReviewStateStorageKey(username) : null;
  const presentation = useMemo(() => ({
    itemOrder,
    nsfwMode,
    hideTikTokItems,
    feedPriorities,
    interleaveFeeds,
    priorityItemIds,
  }), [
    feedPriorities,
    interleaveFeeds,
    priorityItemIds,
    hideTikTokItems,
    itemOrder,
    nsfwMode,
  ]);
  const [session, dispatch] = useReducer(
    reviewSessionReducer,
    presentation,
    createReviewSessionState,
  );

  useEffect(() => {
    dispatch({
      type: 'sessionChanged',
      storageKey,
      restoredProgress: readReviewState(storageKey),
      restoredItemOrder: readReviewItemOrder(storageKey),
    });
  }, [storageKey]);

  // Apply priorities before a snapshot can choose its first current card.
  useEffect(() => {
    dispatch({ type: 'presentationChanged', presentation });
  }, [presentation]);

  useEffect(() => {
    dispatch({ type: 'snapshotChanged', items: loadedItems, isComplete: isSnapshotComplete });
  }, [isSnapshotComplete, loadedItems, storageKey]);

  useEffect(() => {
    if (isSyncFailed) dispatch({ type: 'syncFailed' });
  }, [isSyncFailed, storageKey]);

  useEffect(() => {
    if (session.progressToPersist === null) return;
    writeReviewState(storageKey, session.progressToPersist, session.presentation.itemOrder);
    dispatch({ type: 'persistenceCompleted', progress: session.progressToPersist });
  }, [session.presentation.itemOrder, session.progressToPersist, storageKey]);

  // Persistence and deletion acknowledgements should not restart prefetches.
  const { currentItem, progress, visibleItemIds } = session;
  const activeReviewIds = useMemo(
    () => getActiveReviewIds({ currentItem, progress, visibleItemIds }),
    [currentItem, progress, visibleItemIds],
  );

  const keepFeed = useCallback((id: number, feedId: number) => dispatch({ type: 'keepFeed', id, feedId }), []);
  const deleteItem = useCallback((id: number, title: string, quick: boolean) => {
    dispatch({ type: 'delete', id, title, quick });
  }, []);
  const deletionSucceeded = useCallback((id: number, operationId: number) => {
    dispatch({ type: 'deletionSucceeded', id, operationId });
  }, []);
  const deletionFailed = useCallback((id: number, operationId: number) => {
    dispatch({ type: 'deletionFailed', id, operationId });
  }, []);
  const recoverDeletion = useCallback((id: number) => {
    dispatch({ type: 'recoverDeletion', id });
  }, []);
  const reset = useCallback(() => dispatch({ type: 'reset' }), []);

  return {
    items: session.items,
    currentItem: session.currentItem,
    activeReviewIds,
    hasKeptItems: session.progress.keptItemIds.size > 0,
    keepFeed,
    deleteItem,
    deletionSucceeded,
    deletionFailed,
    recoverDeletion,
    deletions: session.deletions,
    reset,
  };
}
