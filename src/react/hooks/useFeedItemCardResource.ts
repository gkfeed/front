import { useState } from 'react';

import { analyzeFeedItem } from '../domain/feedItemAnalysis';
import { resolveFeedItemPreviewPolicy } from '../domain/feedItemPreviewPolicy';
import { EMPTY_REMOTE_PREVIEW } from '../domain/remotePreview';
import { useFeedItemRemotePreview } from './useFeedItemRemotePreview';
import { useNsfwPreferences } from '../state/nsfwPreferencesContext';
import type { FeedItem } from '../types';
import { usePluginPreferences } from '../state/pluginPreferencesContext';

export function useFeedItemCardResource(item: FeedItem, eagerPreview = false) {
  const { nsfwMode } = useNsfwPreferences();
  const { disabledPlugins } = usePluginPreferences();
  const providerView = analyzeFeedItem(item, disabledPlugins);
  const previewPolicy = resolveFeedItemPreviewPolicy({
    item,
    providerView,
    nsfwMode,
    remotePreview: EMPTY_REMOTE_PREVIEW,
    previewFailures: 0,
  });
  const remotePreview = useFeedItemRemotePreview(item.link, {
    enabled: Boolean(previewPolicy.remoteRequest),
    eagerPreview,
    source: previewPolicy.remoteRequest?.source ?? 'none',
    livePreview: previewPolicy.remoteRequest?.livePreview ?? 'none',
    scopeKey: providerView.provider,
  });
  const [previewFailures, setPreviewFailures] = useState(0);

  // Loaded metadata can replace a feed thumbnail that has already failed. Reset while
  // rendering: an effect could run after the new media reports an error and discard it.
  const { provider } = providerView;
  const { openGraphPreview } = remotePreview;
  const [failureScope, setFailureScope] = useState({ link: item.link, provider, openGraphPreview });
  if (
    failureScope.link !== item.link
    || failureScope.provider !== provider
    || failureScope.openGraphPreview !== openGraphPreview
  ) {
    setFailureScope({ link: item.link, provider, openGraphPreview });
    setPreviewFailures(0);
  }

  const { cardRef, previewStatus } = remotePreview;
  return {
    input: { item, providerView, nsfwMode, remotePreview, previewFailures },
    asyncState: {
      cardRef,
      previewStatus,
      isPreviewPending: previewPolicy.showLoadingPlaceholder && previewStatus === 'pending',
      onPreviewError: () => setPreviewFailures((failures) => failures + 1),
    },
  };
}
