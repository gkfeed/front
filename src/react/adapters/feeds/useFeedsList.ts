import { useCallback } from 'react';

import { useAsyncLoad } from '../../hooks/useAsyncLoad';
import { useAuth } from '../../state/useAuth';
import { useFeatureUseCases } from '../../state/useFeatureUseCases';
import { getRequestErrorMessage } from '../../presentation/requestErrorMessage';

type Translator = (key: string) => string;

export function useFeedsList(t: Translator) {
  const { user } = useAuth();
  const { feeds } = useFeatureUseCases();
  const load = useCallback(
    (signal: AbortSignal) => feeds.loadFeeds(user, signal),
    [user, feeds],
  );
  const { result: loadedFeeds = [], error, isLoading, retry } = useAsyncLoad(load);

  return {
    feeds: loadedFeeds,
    errorMessage: error ? getRequestErrorMessage(error, t, 'feed.unableConnection') : '',
    isLoading,
    retry,
  };
}
