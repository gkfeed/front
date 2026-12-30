import { getFeedItemDescription, getGogOfferDescription, getRutubeVideoDescription } from './feedItemDescription';
import { resolveFeedItemPreviewPolicy, type FeedItemPreviewInput } from './feedItemPreviewPolicy';
import type { FeedItemPreview, FeedItemProviderViewModel } from './feedItemPreviewTypes';
import type { FeedItemCardImagePreview, FeedItemCardPresentation } from './feedItemCardContracts';
import { EPIC_STORE_ORIGIN } from '../../../shared/feedTypes';
import { getHltvSnapshot } from '../../../shared/providerData/hltv';
import { getOneFootballSnapshot } from '../../../shared/providerData/oneFootball';
import { getVkStatus } from '../../../shared/providerData/vk';
import { isFeedNoticeLink } from './feedItemUrls';
import { filterRemotePreviewForProvider } from './remotePreview';

export type { FeedItemCardPresentation } from './feedItemCardContracts';

export function buildFeedItemCardPresentation(input: FeedItemPreviewInput): FeedItemCardPresentation {
  const { item, providerView } = input;
  const { provider, url, hostname } = providerView;
  const { openGraphPreview, liquipediaMatch } = filterRemotePreviewForProvider(input.remotePreview, provider);
  const {
    preview, visiblePreview, remoteItemPreview, isNsfw, shouldBlurNsfw, shouldHideNsfw,
  } = resolveFeedItemPreviewPolicy(input);
  const providerData = openGraphPreview?.providerData;
  const hltvSnapshot = getHltvSnapshot(providerData);
  // Prefer parsed match data over HLTV's generated screenshot, which can capture a 404 page.
  const hltvMatchTeams = hltvSnapshot?.teams ?? null;
  const isFeedNotice = isFeedNoticeLink(item.link);
  const isEpicGiveaway = url?.origin === EPIC_STORE_ORIGIN && item.text.startsWith('Free from ');
  const isRutubeVideo = hostname === 'rutube.ru' && /^\/video\/[a-f0-9]{32}\/$/.test(url?.pathname ?? '');
  const feedDescription = () => getFeedItemDescription(item.text, item.title);
  const description = isFeedNotice || provider === 'vk' || isEpicGiveaway || (provider === 'generic' && hostname === 'soundcloud.com')
    ? feedDescription()
    : provider === 'rezka'
      ? openGraphPreview?.description || feedDescription()
      : isRutubeVideo ? getRutubeVideoDescription(item.text) : getGogOfferDescription(item.text, url);
  const isArticle = openGraphPreview?.type?.toLowerCase() === 'article'
    || hostname === 'trashbox.ru'
    || hostname?.endsWith('.trashbox.ru') === true;

  return {
    ...resolveProviderViewModel(providerView, isImagePreview(visiblePreview)),
    item,
    preview,
    visiblePreview,
    canReadArticle: isArticle && !isFeedNotice && provider !== 'vk' && !isEpicGiveaway,
    imagePreview: resolveImagePreview(provider, visiblePreview, remoteItemPreview?.src),
    openGraphPreview,
    liquipediaMatch,
    description,
    isEpicGiveaway,
    isRutubeVideo,
    isNsfw,
    shouldBlurNsfw,
    shouldHideNsfw,
    hltvMatchTeams,
    hltvSnapshot,
    hltvImageScore: !hltvMatchTeams && hltvSnapshot?.status === 'over' ? hltvSnapshot.score : null,
    oneFootballSnapshot: getOneFootballSnapshot(providerData),
    vkStatus: getVkStatus(providerData),
  };
}

function resolveProviderViewModel(view: FeedItemProviderViewModel, isImage: boolean): FeedItemProviderViewModel {
  if ('simpleImage' in view) return { ...view, simpleImage: isImage };
  return view.provider === 'instagram' ? { ...view, media: isImage ? 'photo' : 'video' } : view;
}

function resolveImagePreview(
  provider: FeedItemProviderViewModel['provider'],
  visiblePreview: FeedItemPreview | null,
  remotePreviewSource: string | undefined,
): FeedItemCardImagePreview {
  if (!isImagePreview(visiblePreview)) return { type: 'none' };
  if (visiblePreview.src.startsWith('/bff/reddit-preview-image?')) {
    return { type: 'generated', source: provider === 'reddit' ? 'reddit' : 'other' };
  }
  return { type: provider === 'hltv' && visiblePreview.src === remotePreviewSource ? 'hltv' : 'none' };
}

function isImagePreview(preview: FeedItemPreview | null): preview is FeedItemPreview & { type?: undefined } {
  return Boolean(preview && preview.type === undefined);
}
