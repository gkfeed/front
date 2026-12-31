import { isInstagramMediaUrl } from '../../../shared/urlRules';
import { getRedditStatus } from '../../../shared/providerData/reddit';
import type { FeedItem } from '../types';
import type { NsfwMode, RemotePreview, RemotePreviewSource } from './feedItemCardContracts';
import { getGogOfferDescription } from './feedItemDescription';
import { getRemoteFeedItemPreview } from './feedItemRemotePreview';
import { getFeedItemProviderLoadingRules } from './feedItemProviderPresentation';
import type { FeedItemPreview, FeedItemProvider, FeedItemProviderViewModel } from './feedItemPreviewTypes';
import { isFeedNoticeLink } from './feedItemUrls';
import { isNsfwLink } from './nsfw';
import { getTikTokEmbedPreview } from './tiktokPreview';
import { filterRemotePreviewForProvider } from './remotePreview';

export type FeedItemPreviewInput = {
  item: FeedItem;
  providerView: FeedItemProviderViewModel;
  nsfwMode: NsfwMode;
  remotePreview: RemotePreview;
  previewFailures: number;
};

type SelectedPreview = {
  preview: FeedItemPreview | null;
  remoteItemPreview: FeedItemPreview | null;
  tiktokEmbedPreview: FeedItemPreview | null;
};

type FeedItemPreviewPolicy = Omit<SelectedPreview, 'tiktokEmbedPreview'> & {
  remoteRequest: { source: Exclude<RemotePreviewSource, 'none'>; livePreview: 'none' | 'hltv' } | null;
  visiblePreview: FeedItemPreview | null;
  isNsfw: boolean;
  shouldBlurNsfw: boolean;
  shouldHideNsfw: boolean;
  showLoadingPlaceholder: boolean;
};

/** Providers whose remote response adds data even when the feed has its own preview. */
const REMOTE_DATA_PROVIDERS: ReadonlySet<FeedItemProvider> = new Set([
  'liveball', 'onefootball', 'reddit', 'rezka', 'sasflix', 'vk', 'youtube',
]);

/** The single decision point for requesting and selecting feed item previews. */
export function resolveFeedItemPreviewPolicy({
  item,
  providerView,
  nsfwMode,
  remotePreview,
  previewFailures,
}: FeedItemPreviewInput): FeedItemPreviewPolicy {
  remotePreview = filterRemotePreviewForProvider(remotePreview, providerView.provider);
  const { remotePreview: source, livePreview, loadingPlaceholder } = getFeedItemProviderLoadingRules(providerView.provider);
  const isNsfw = isNsfwLink(item.link);
  const shouldHideNsfw = isNsfw && nsfwMode === 'hide';
  const remoteRequest = source !== 'none' && !shouldHideNsfw && needsRemotePreview(item, providerView)
    ? { source, livePreview }
    : null;
  const { preview, remoteItemPreview, tiktokEmbedPreview } = selectPreview(item, providerView, remotePreview);

  return {
    remoteRequest,
    preview,
    visiblePreview: shouldHideNsfw || remotePreview.liquipediaMatch
      ? null
      : selectVisiblePreview(preview, tiktokEmbedPreview, previewFailures),
    remoteItemPreview,
    isNsfw,
    shouldBlurNsfw: isNsfw && nsfwMode === 'blur',
    shouldHideNsfw,
    showLoadingPlaceholder: Boolean(remoteRequest)
      && (loadingPlaceholder === 'always' || (loadingPlaceholder === 'when-missing' && !providerView.localPreview)),
  };
}

function needsRemotePreview(item: FeedItem, { provider, url, localPreview }: FeedItemProviderViewModel): boolean {
  if (isFeedNoticeLink(item.link) || getGogOfferDescription(item.text, url)) return false;
  return REMOTE_DATA_PROVIDERS.has(provider)
    || (provider === 'instagram' && Boolean(url && isInstagramMediaUrl(url)))
    || !localPreview?.src;
}

function selectPreview(
  item: FeedItem,
  { provider, localPreview }: FeedItemProviderViewModel,
  { openGraphPreview }: RemotePreview,
): SelectedPreview {
  if (provider === 'reddit' && getRedditStatus(openGraphPreview?.providerData) === 'deleted') {
    return { preview: null, remoteItemPreview: null, tiktokEmbedPreview: null };
  }
  const loadedPreview = getRemoteFeedItemPreview(openGraphPreview, item.title, provider);
  const remoteItemPreview = (provider === 'rezka' || provider === 'vk') && loadedPreview && localPreview?.src
    ? { ...loadedPreview, fallbackSrc: localPreview.src }
    : loadedPreview;
  if (provider === 'vk' && remoteItemPreview && remoteItemPreview.type === undefined
    && !remoteItemPreview.imageUrls && localPreview?.imageUrls) {
    remoteItemPreview.imageUrls = [remoteItemPreview.src, ...localPreview.imageUrls.slice(1)];
  }
  const tiktokEmbedPreview = provider === 'tiktok' ? getTikTokEmbedPreview(item) : null;
  const prefersRemotePreview = provider === 'rezka' || provider === 'vk' || provider === 'reddit'
    || (provider === 'instagram' && openGraphPreview?.type === 'video');
  const preview = provider === 'tiktok'
    ? tiktokEmbedPreview ?? localPreview
    : prefersRemotePreview ? remoteItemPreview ?? localPreview : localPreview ?? remoteItemPreview;

  return { preview, remoteItemPreview, tiktokEmbedPreview };
}

function selectVisiblePreview(
  preview: FeedItemPreview | null,
  tiktokEmbedPreview: FeedItemPreview | null,
  previewFailures: number,
): FeedItemPreview | null {
  if (!preview || previewFailures === 0) return preview;
  if (previewFailures > 1) return null;
  if (preview.type === 'video' && tiktokEmbedPreview) return tiktokEmbedPreview;
  const fallbackSource = preview.type === 'video' ? preview.poster : preview.fallbackSrc;
  return fallbackSource ? { src: fallbackSource, alt: preview.alt } : null;
}
