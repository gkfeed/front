import { useCallback } from 'react';

import { useAsyncResource } from './useAsyncResource';

export function useYoutubeResource<T>(
  videoId: string,
  enabled: boolean,
  fetchPreview: (url: string, signal: AbortSignal) => Promise<T>,
) {
  const load = useCallback((signal: AbortSignal) => (
    fetchPreview(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`, signal)
  ), [fetchPreview, videoId]);
  return useAsyncResource(load, { enabled, key: videoId });
}
