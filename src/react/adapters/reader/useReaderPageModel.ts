import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';

import { useFeedRecommendationScores } from '../../hooks/useFeedRecommendationScores';
import { useFeedReader } from './useFeedReader';
import { useReviewShortcuts } from '../../hooks/useReviewShortcuts';
import { getRequestErrorMessage } from '../../presentation/requestErrorMessage';
import {
  exitReaderFullscreen,
  isAutomaticFallbackFullscreen,
} from '../../platform/readerFullscreen';
import { getReaderMode, useDefaultReaderMode } from '../../state/readerMode';
import { useReaderItemOrderPreferences } from '../../state/readerItemOrderPreferencesContext';

export type { FeedItemDeletion } from '../../hooks/reviewSession';

type Translator = (key: string) => string;

export function useReaderPageModel(t: Translator) {
  const reviewPanelRef = useRef<HTMLDivElement>(null);
  const { search } = useLocation();
  const mode = getReaderMode(search, useDefaultReaderMode());
  const { itemOrder } = useReaderItemOrderPreferences();

  useEffect(() => () => {
    void exitReaderFullscreen();
  }, []);

  useEffect(() => {
    if (mode === 'review' || !isAutomaticFallbackFullscreen()) return;
    void exitReaderFullscreen();
  }, [mode]);

  const reader = useFeedReader({
    prefetchNextPreviews: mode === 'review',
    observeReview: mode === 'review',
    itemOrder,
  });
  const feedScores = useFeedRecommendationScores(mode === 'review');
  useReviewShortcuts({
    mode,
    currentItem: reader.currentItem,
    isDeleting: reader.currentItem ? reader.isItemPending(reader.currentItem.id) : false,
    onKeep: reader.keepItem,
    onDelete: reader.deleteItem,
  });

  const waitingForMoreReviewItems = mode === 'review'
    && !reader.isSyncComplete
    && !reader.loadFailed
    && !reader.currentItem;
  const isLoading = reader.isLoading || waitingForMoreReviewItems;

  return {
    ...reader,
    currentFeedScore: feedScores.result?.feeds.find((score) => score.feedId === reader.currentItem?.feedId),
    mode,
    itemOrder,
    reviewPanelRef,
    isLoading,
    hasLoadedContent: !isLoading && (!reader.loadFailed || reader.items.length > 0 || !!reader.currentItem)
      && !(mode === 'review' && !reader.isSyncComplete && !reader.currentItem),
    loadErrorMessage: reader.loadFailed
      ? getRequestErrorMessage(reader.loadError, t, 'reader.loadError')
      : '',
  };
}
