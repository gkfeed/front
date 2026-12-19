import { isInstagramMediaUrl } from '../../../shared/urlRules';
import type { FeedItem } from '../types';
import type {
  NsfwMode,
  RemotePreview,
  RemotePreviewSource,
} from './feedItemCardContracts';
import { getFeedItemDescription, getGogOfferDescription } from './feedItemDescription';
import { getRemoteFeedItemPreview } from './feedItemRemotePreview';
import { getFeedItemProviderLoadingRules } from './feedItemProviderPresentation';
import type { FeedItemProviderLoadingRules } from './feedItemProviderPresentation';
import type {
  FeedItemPreview,
  FeedItemProviderViewModel,
} from './feedItemPreviewTypes';
import { isNsfwLink } from './nsfw';
import { getTikTokEmbedPreview } from './tiktokPreview';
import { filterRemotePreviewForProvider } from './remotePreview';
import { getRedditStatus } from '../../../shared/providerData/reddit';

export type FeedItemRemotePreviewRequest = {
  source: Exclude<RemotePreviewSource, 'none'>;
  livePreview: 'none' | 'hltv';
};

export type FeedItemPreviewPolicy = {
  remoteRequest: FeedItemRemotePreviewRequest | null;
  preview: FeedItemPreview | null;
  visiblePreview: FeedItemPreview | null;
  remoteItemPreview: FeedItemPreview | null;
  isNsfw: boolean;
  shouldBlurNsfw: boolean;
  shouldHideNsfw: boolean;
  showLoadingPlaceholder: boolean;
};

/** The single decision point for requesting and selecting feed item previews. */
export function resolveFeedItemPreviewPolicy({
  item,
  providerView,
  nsfwMode,
  remotePreview,
  previewFailures,
}: {
  item: FeedItem;
  providerView: FeedItemProviderViewModel;
  nsfwMode: NsfwMode;
  remotePreview: RemotePreview;
  previewFailures: number;
}): FeedItemPreviewPolicy {
  remotePreview = filterRemotePreviewForProvider(remotePreview, providerView.provider);
  const loading = getFeedItemProviderLoadingRules(providerView.provider);
  const isNsfw = isNsfwLink(item.link);
  const shouldBlurNsfw = isNsfw && nsfwMode === 'blur';
  const shouldHideNsfw = isNsfw && nsfwMode === 'hide';
  const remoteRequest = shouldRequestRemotePreview(item, providerView, loading, shouldHideNsfw)
    && loading.remotePreview !== 'none'
    ? { source: loading.remotePreview, livePreview: loading.livePreview }
    : null;
  const { preview, remoteItemPreview, tiktokEmbedPreview } = selectPreview(
    item,
    providerView,
    remotePreview,
    loading.previewMode,
  );

  const visiblePreview = shouldHideNsfw
    ? null
    : selectVisiblePreview(
      preview,
      tiktokEmbedPreview,
      previewFailures,
      Boolean(remotePreview.liquipediaMatch),
    );

  return {
    remoteRequest,
    preview,
    visiblePreview,
    remoteItemPreview,
    isNsfw,
    shouldBlurNsfw,
    shouldHideNsfw,
    showLoadingPlaceholder: loading.loadingPlaceholder !== 'none'
      && Boolean(remoteRequest)
      && (loading.loadingPlaceholder === 'always' || !providerView.localPreview),
  };
}

function shouldRequestRemotePreview(
  item: FeedItem,
  providerView: FeedItemProviderViewModel,
  loading: FeedItemProviderLoadingRules,
  shouldHideNsfw: boolean,
): boolean {
  const { localPreview, url } = providerView;
  const usesVkDescription = loading.description === 'vk';
  const feedDescription = usesVkDescription
    ? getFeedItemDescription(item.text, item.title)
    : null;

  return !shouldHideNsfw
    && !getGogOfferDescription(item.text, url)
    && (providerView.provider === 'reddit'
      || providerView.provider === 'liveball'
      || providerView.provider === 'vk'
      || providerView.provider === 'rezka'
      || (providerView.provider === 'instagram' && Boolean(url && isInstagramMediaUrl(url)))
      || providerView.provider === 'sasflix'
      || providerView.provider === 'onefootball'
      || providerView.provider === 'youtube'
      || !(localPreview?.src && (!usesVkDescription || feedDescription)));
}

function selectPreview(
  item: FeedItem,
  providerView: FeedItemProviderViewModel,
  remotePreview: RemotePreview,
  previewMode: 'local-first' | 'tiktok-embed',
): {
  preview: FeedItemPreview | null;
  remoteItemPreview: FeedItemPreview | null;
  tiktokEmbedPreview: FeedItemPreview | null;
} {
  const { localPreview } = providerView;
  const localPreviewSource = localPreview?.src;
  const isRezka = providerView.provider === 'rezka';
  const isReddit = providerView.provider === 'reddit';
  if (isReddit && getRedditStatus(remotePreview.openGraphPreview?.providerData) === 'deleted') {
    return { preview: null, remoteItemPreview: null, tiktokEmbedPreview: null };
  }
  const isVk = providerView.provider === 'vk';
  const loadedRemotePreview = getRemoteFeedItemPreview(remotePreview.openGraphPreview, item.title, providerView.provider);
  const instagramVideoPreview = providerView.provider === 'instagram'
    && remotePreview.openGraphPreview?.type === 'video'
    ? loadedRemotePreview
    : null;
  const prefersRemotePreview = isRezka || isVk || isReddit;
  const remoteItemPreview = prefersRemotePreview && loadedRemotePreview && localPreviewSource
    && !isReddit
    ? { ...loadedRemotePreview, fallbackSrc: localPreviewSource }
    : loadedRemotePreview;
  if (isVk && remoteItemPreview && remoteItemPreview.type === undefined
    && !remoteItemPreview.imageUrls && localPreview?.imageUrls) {
    remoteItemPreview.imageUrls = [remoteItemPreview.src, ...localPreview.imageUrls.slice(1)];
  }
  const tiktokEmbedPreview = previewMode === 'tiktok-embed'
    ? getTikTokEmbedPreview(item)
    : null;
  const preview = previewMode === 'tiktok-embed'
    ? tiktokEmbedPreview ?? localPreview
    : instagramVideoPreview
      ? instagramVideoPreview
      : prefersRemotePreview
        ? remoteItemPreview ?? localPreview
        : localPreview ?? remoteItemPreview;

  return { preview, remoteItemPreview, tiktokEmbedPreview };
}

function selectVisiblePreview(
  preview: FeedItemPreview | null,
  tiktokEmbedPreview: FeedItemPreview | null,
  previewFailures: number,
  hasLiquipediaMatch: boolean,
): FeedItemPreview | null {
  if (hasLiquipediaMatch) return null;
  if (previewFailures === 1 && preview?.type === 'video') {
    return tiktokEmbedPreview ?? (preview.poster
      ? { src: preview.poster, alt: preview.alt }
      : null);
  }
  const fallbackPreview = getFallbackPreview(preview);
  if (previewFailures === 1 && fallbackPreview) return fallbackPreview;
  return previewFailures > 0 ? null : preview;
}

function getFallbackPreview(preview: FeedItemPreview | null): FeedItemPreview | null {
  const fallbackSource = preview && 'fallbackSrc' in preview && typeof preview.fallbackSrc === 'string'
    ? preview.fallbackSrc
    : null;
  return preview && fallbackSource
    ? { src: fallbackSource, alt: preview.alt }
    : null;
}
