import { useEffect } from 'react';

import { useFeedRecommendationScores } from '../../hooks/useFeedRecommendationScores';
import { useFeedReader } from './useFeedReader';
import { useReviewShortcuts } from '../../hooks/useReviewShortcuts';
import { getRequestErrorMessage } from '../../presentation/requestErrorMessage';
import { exitReaderFullscreen } from '../../platform/readerFullscreen';
import { useReaderItemOrderPreferences } from '../../state/readerItemOrderPreferencesContext';

export type { FeedItemDeletion } from '../../hooks/reviewSession';

type Translator = (key: string) => string;

export function useReaderPageModel(t: Translator) {
  const { itemOrder } = useReaderItemOrderPreferences();

  useEffect(() => () => {
    void exitReaderFullscreen();
  }, []);

  const reader = useFeedReader(itemOrder);
  const feedScores = useFeedRecommendationScores();
  useReviewShortcuts({
    currentItem: reader.currentItem,
    isDeleting: reader.isDeleting,
    onKeep: reader.keepItem,
    onDelete: reader.deleteItem,
  });

  return {
    ...reader,
    currentFeedScore: feedScores.result?.feeds.find((score) => score.feedId === reader.currentItem?.feedId),
    hasLoadedContent: !reader.isLoading && reader.isSyncComplete && !reader.loadFailed,
    loadErrorMessage: reader.loadFailed
      ? getRequestErrorMessage(reader.loadError, t, 'app.loadErrorHint')
      : '',
  };
}
