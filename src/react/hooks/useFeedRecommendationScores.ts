import { useCallback, useEffect } from 'react';

import { RECOMMENDATION_SCORES_UPDATED_EVENT } from '../../../shared/recommendationEvents';
import { getFeedRecommendationScores } from '../services/feedRecommendationScores';
import { useAuth } from '../state/useAuth';
import { getRecommendationSubjectId } from '../telemetry/recommendationSubject';
import { useAsyncResource } from './useAsyncResource';

export function useFeedRecommendationScores() {
  const { user } = useAuth();
  const username = user?.name;
  const load = useCallback((signal: AbortSignal) => {
    if (!username) throw new Error('Missing score subject');
    return getFeedRecommendationScores(getRecommendationSubjectId(username), signal);
  }, [username]);
  const resource = useAsyncResource(load, { enabled: !!username, key: username });
  const { retry } = resource;

  useEffect(() => {
    window.addEventListener(RECOMMENDATION_SCORES_UPDATED_EVENT, retry);
    return () => window.removeEventListener(RECOMMENDATION_SCORES_UPDATED_EVENT, retry);
  }, [retry]);

  return resource;
}
