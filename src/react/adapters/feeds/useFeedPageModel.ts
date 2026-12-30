import { useCallback, useState } from 'react';

import { useAsyncResource } from '../../hooks/useAsyncResource';
import { useAuth } from '../../state/useAuth';
import { useFeatureUseCases } from '../../state/featureUseCasesContext';
import { isNotFoundError } from '../../domain/requestError';
import { getRequestErrorMessage } from '../../presentation/requestErrorMessage';

type DeleteState = 'idle' | 'confirming' | 'deleting' | 'error';
export type FeedLoadStatus = 'loading' | 'success' | 'error' | 'not-found';
export type FeedDeleteStatus = DeleteState;

export function useFeedPageModel(
  feedIdParam: string | undefined,
  onDeleted: () => void,
  t: (key: string) => string,
) {
  const { user } = useAuth();
  const { feeds } = useFeatureUseCases();
  const [deleteState, setDeleteState] = useState<DeleteState>('idle');
  const feedId = parseFeedId(feedIdParam);
  const load = useCallback(
    (signal: AbortSignal) => feeds.loadFeed(feedId, user, signal),
    [user, feedId, feeds],
  );
  const {
    result: feed,
    status: asyncLoadStatus,
    error: loadError,
    retry: retryLoad,
  } = useAsyncResource(load);
  const loadStatus: FeedLoadStatus = (feeds.isFeedNotFoundError(loadError)
    || isNotFoundError(loadError))
    ? 'not-found'
    : asyncLoadStatus === 'idle' ? 'loading' : asyncLoadStatus;
  const loadErrorMessage = loadStatus === 'error'
    ? getRequestErrorMessage(loadError, t, 'feedDetails.loadErrorHint')
    : '';
  const isDeleting = deleteState === 'deleting';

  const deleteLoadedFeed = useCallback(async () => {
    if (feedId === null || isDeleting) return;

    setDeleteState('deleting');

    try {
      await feeds.deleteFeed(feedId, user);
      onDeleted();
    } catch {
      setDeleteState('error');
    }
  }, [user, feedId, feeds, isDeleting, onDeleted]);

  const requestDelete = useCallback(() => {
    setDeleteState('confirming');
  }, []);

  const cancelDelete = useCallback(() => {
    if (!isDeleting) setDeleteState('idle');
  }, [isDeleting]);

  return {
    feed,
    loadStatus,
    loadError,
    loadErrorMessage,
    deleteStatus: deleteState,
    retryLoad,
    requestDelete,
    cancelDelete,
    deleteFeed: deleteLoadedFeed,
  };
}

function parseFeedId(feedIdParam: string | undefined): number | null {
  const feedId = Number(feedIdParam);

  return Number.isSafeInteger(feedId) && feedId > 0 ? feedId : null;
}
