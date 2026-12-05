import { useCallback } from 'react';

import type { TikTokCommentsPreview } from '../../../shared/tiktokContracts';
import { useFeatureUseCases } from '../state/featureUseCasesContext';
import { useAsyncResource } from './useAsyncResource';

export function useTikTokComments(link: string, enabled: boolean) {
  const { preview } = useFeatureUseCases();
  const load = useCallback(
    (signal: AbortSignal) => preview.loadTikTokComments(link, signal),
    [link, preview],
  );
  const { status, result, retry } = useAsyncResource<TikTokCommentsPreview>(load, { enabled, key: link });

  return {
    status,
    comments: result?.comments ?? null,
    remoteDescription: result?.description ?? null,
    creator: result?.creatorName ? {
      name: result.creatorName,
      avatarUrl: result.creatorAvatarUrl,
    } : null,
    isLoading: status === 'loading',
    loadFailed: status === 'error',
    retry,
  };
}
