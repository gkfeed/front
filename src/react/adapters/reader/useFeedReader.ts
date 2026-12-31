import { useCallback, useEffect, useMemo, useRef } from 'react';

import { classifyRecommendationEvent } from '../../../../shared/recommendationScoring';
import { readerDiagnostic } from '../../services/readerDiagnostics';
import { useNsfwPreferences } from '../../state/nsfwPreferencesContext';
import { useTikTokPreferences } from '../../state/useTikTokPreferences';
import { usePluginPreferences } from '../../state/pluginPreferencesContext';
import { useAuth } from '../../state/useAuth';
import type { ReaderMode } from '../../state/readerMode';
import type { ReaderItemOrder } from '../../state/readerItemOrder';
import { useFeedItems } from '../../hooks/useFeedItems';
import { useReviewSession } from '../../hooks/useReviewSession';
import { useReviewPreviewPrefetch } from '../../hooks/useReviewPreviewPrefetch';
import { useAsyncResource } from '../../hooks/useAsyncResource';
import { useFeedPriority } from '../../state/feedPriorityContext';
import { useReviewObservation } from '../../telemetry/useReviewObservation';
import { useFeedDecisions } from '../../state/useFeedDecisions';
import { getFeedPriorities } from '../../state/feedPriority';
import { useFeatureUseCases } from '../../state/featureUseCasesContext';
import { getPriorityReaderItemIds } from '../../features/reader/readerItemPriority';
import { getRenamedInstagramProfile } from '../../domain/renamedInstagramProfile';
import type { Feed, FeedItem } from '../../types';

const EMPTY_SOURCES: Feed[] = [];

/** Connects the Reader transaction model to loading, deletion, and cache I/O. */
export function useFeedReader(mode: ReaderMode, itemOrder: ReaderItemOrder) {
  const isReview = mode === 'review';
  const { user } = useAuth();
  const { feeds } = useFeatureUseCases();
  const { nsfwMode } = useNsfwPreferences();
  const { hideTikTokItems } = useTikTokPreferences();
  const { disabledPlugins } = usePluginPreferences();
  const { isAutomaticEnabled } = useFeedPriority();
  const username = user?.name ?? null;
  const { decisions, recordDecision } = useFeedDecisions(username);
  const loadSources = useCallback(
    (signal: AbortSignal) => feeds.loadFeeds(user, signal),
    [user, feeds],
  );
  const {
    result: sources = EMPTY_SOURCES,
    error: sourceError,
    isLoading: isSourcesLoading,
    retry: retrySources,
    update: updateSources,
  } = useAsyncResource(loadSources);
  const sourcesReady = !isSourcesLoading && !sourceError;
  const {
    loadedItems,
    status,
    error: loadError,
    isLoading: isFeedLoading,
    isSyncComplete,
    isSnapshotComplete,
    retry,
  } = useFeedItems(user);
  const feedPriorities = useMemo(
    () => getFeedPriorities(isAutomaticEnabled ? decisions : []),
    [decisions, isAutomaticEnabled],
  );
  const priorityItemIds = useMemo(
    () => getPriorityReaderItemIds(loadedItems ?? [], sources, disabledPlugins),
    [loadedItems, sources, disabledPlugins],
  );
  const {
    items: reviewItems,
    currentItem: reviewCurrentItem,
    activeReviewIds,
    hasKeptItems,
    keepFeed,
    deleteItem: startDeletion,
    deletionSucceeded,
    deletionFailed,
    recoverDeletion,
    deletions,
    reset,
  } = useReviewSession({
    loadedItems: sourcesReady ? loadedItems : undefined,
    username,
    isSyncComplete,
    isSnapshotComplete,
    isSyncFailed: status === 'error',
    itemOrder,
    nsfwMode,
    hideTikTokItems: hideTikTokItems && !disabledPlugins.has('tiktok'),
    feedPriorities,
    interleaveFeeds: isAutomaticEnabled,
    priorityItemIds,
  });
  const items = sourceError ? undefined : reviewItems;
  const currentItem = sourcesReady ? reviewCurrentItem : undefined;
  const observeDecision = useReviewObservation(isReview ? currentItem : undefined);
  const attemptedDeletions = useRef(new Set<string>());
  const loadFailed = status === 'error' || sourceError !== null;
  const waitingForItems = !isSyncComplete && !loadFailed && !currentItem && (isReview || items?.length === 0);
  const isLoading = isFeedLoading || isSourcesLoading || waitingForItems;

  const { nextItems, takeStoryVideo } = useReviewPreviewPrefetch({
    enabled: isReview,
    items: items ?? [],
    activeReviewIds,
  });

  useEffect(() => {
    deletions.forEach((deletion) => {
      if (deletion.status !== 'pending') return;
      const attemptKey = `${deletion.operationId}:${deletion.attempt}`;
      if (attemptedDeletions.current.has(attemptKey)) return;
      attemptedDeletions.current.add(attemptKey);

      void feeds.deleteFeedItem(deletion.itemId, user)
        .then(() => deletionSucceeded(deletion.itemId, deletion.operationId))
        .catch(() => deletionFailed(deletion.itemId, deletion.operationId));
    });
  }, [deletionFailed, deletionSucceeded, deletions, feeds, user]);

  const keepItem = useCallback(() => {
    if (!currentItem) return;

    const observation = observeDecision('keep');
    recordDecision({ itemId: currentItem.id, feedId: currentItem.feedId, kept: true, decidedAt: Date.now(),
      activeMs: observation?.activeMs, viewedThresholdMs: observation?.viewedThresholdMs });
    keepFeed(currentItem.id, currentItem.feedId);
  }, [currentItem, keepFeed, observeDecision, recordDecision]);

  const deleteCurrentItem = useCallback(() => {
    if (!currentItem) return;

    const started = import.meta.env.DEV ? performance.now() : 0;
    const observation = observeDecision('delete');
    const observed = import.meta.env.DEV ? performance.now() : 0;
    recordDecision({ itemId: currentItem.id, feedId: currentItem.feedId, kept: false, decidedAt: Date.now(),
      activeMs: observation?.activeMs, viewedThresholdMs: observation?.viewedThresholdMs });
    const recorded = import.meta.env.DEV ? performance.now() : 0;
    const quick = observation !== null && classifyRecommendationEvent(observation) === 'delete_immediately';
    startDeletion(currentItem.id, currentItem.title.trim() || currentItem.text.trim(), quick);
    if (import.meta.env.DEV) readerDiagnostic('decision-work', currentItem.id,
      `observe=${Math.round(observed - started)} record=${Math.round(recorded - observed)} dispatch=${Math.round(performance.now() - recorded)}`);
  }, [currentItem, observeDecision, recordDecision, startDeletion]);

  const renameFeed = useCallback(async (item: FeedItem, url: string) => {
    const updated = await feeds.updateFeedUrl(item.feedId, url, user);
    const updatedById = new Map(updated.map((feed) => [feed.id, feed]));
    updateSources((current) => current.map((feed) => updatedById.get(feed.id) ?? feed));
    // Posts and stories report the same rename separately, and unanswered reports repeat.
    const resolved = (loadedItems ?? []).filter((candidate) => candidate.id !== item.id
      && updatedById.has(candidate.feedId) && getRenamedInstagramProfile(candidate.link)?.url === url);
    [...resolved, item].forEach(({ id, title, text }) => startDeletion(id, title.trim() || text.trim(), true));
  }, [feeds, loadedItems, startDeletion, updateSources, user]);

  const retryLoad = useCallback(() => {
    retry();
    retrySources();
  }, [retry, retrySources]);

  return {
    items: items ?? [],
    sources,
    currentItem,
    isLoading,
    isSyncComplete,
    isDeleting: deletions.some(({ itemId, status }) => itemId === currentItem?.id && status === 'pending'),
    loadFailed,
    loadError: sourceError ?? loadError,
    failedDeletions: deletions.filter((deletion) => deletion.status === 'failed'),
    nextItems,
    takeStoryVideo,
    remainingCount: activeReviewIds.length,
    hasKeptItems,
    keepItem,
    deleteItem: deleteCurrentItem,
    renameFeed,
    recoverDeletion,
    resetReview: reset,
    retryLoad,
  };
}
