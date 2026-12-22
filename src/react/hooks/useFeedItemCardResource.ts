import { useEffect, useState } from 'react';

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

  useEffect(() => {
    // Loaded metadata can replace a feed thumbnail that has already failed.
    setPreviewFailures(0);
  }, [item.link, providerView.provider, remotePreview.openGraphPreview]);

  return {
    providerView,
    nsfwMode,
    shouldHideNsfw: previewPolicy.shouldHideNsfw,
    cardRef: remotePreview.cardRef,
    openGraphPreview: remotePreview.openGraphPreview,
    liquipediaMatch: remotePreview.liquipediaMatch,
    previewStatus: remotePreview.previewStatus,
    previewFailures,
    isPreviewPending: previewPolicy.showLoadingPlaceholder
      && remotePreview.previewStatus === 'pending',
    onPreviewError: () => setPreviewFailures((failures) => failures + 1),
  };
}
