import { createFeedUseCases } from '../features/feeds/feedUseCases';
import type { AuthApplicationPort } from '../features/featurePorts';
import {
  createFeed as createFeedRequest,
  createInbox,
  deleteFeedById,
  deleteFeedItemById,
  getAllFeeds,
  getFeedById,
  updateFeedUrl,
} from '../services/feeds';
import { getFeedItemChanges, syncFeedItems } from '../services/feedItems';
import { shareItem } from '../services/shares';
import * as auth from '../services/auth';
import { loadRemotePreview as loadRemotePreviewRequest, reprioritizeRemotePreview, getCachedRemotePreview } from '../services/remotePreview';
import { getOpenGraphPreview } from '../services/openGraph';
import { getArticle, getArticleSummary } from '../services/article';
import { fetchTikTokComments } from '../services/tiktokComments';
import { fetchYoutubeComments, fetchYoutubeTimecodes } from '../services/youtubeResources';
import {
  deleteFeedItemsCache,
  readFeedItemsCache,
  removeCachedFeedItem,
  updateCachedFeedCursor,
  applyCachedFeedChanges,
  writeFeedItemsCache,
} from '../services/feedItemsCache';

type PreviewUseCases = {
  loadArticle: typeof getArticle;
  loadArticleSummary: typeof getArticleSummary;
  loadOpenGraphPreview: typeof getOpenGraphPreview;
  loadTikTokComments: typeof fetchTikTokComments;
  loadYoutubeComments: typeof fetchYoutubeComments;
  loadYoutubeTimecodes: typeof fetchYoutubeTimecodes;
  loadRemotePreview: typeof loadRemotePreviewRequest;
  reprioritizeRemotePreview?: typeof reprioritizeRemotePreview;
  getCachedRemotePreview?: typeof getCachedRemotePreview;
};

export function createFeatureComposition() {
  const preview: PreviewUseCases = {
    loadArticle: getArticle,
    loadArticleSummary: getArticleSummary,
    loadOpenGraphPreview: getOpenGraphPreview,
    loadTikTokComments: fetchTikTokComments,
    loadYoutubeComments: fetchYoutubeComments,
    loadYoutubeTimecodes: fetchYoutubeTimecodes,
    loadRemotePreview: loadRemotePreviewRequest,
    reprioritizeRemotePreview,
    getCachedRemotePreview,
  };
  return {
    auth: auth satisfies AuthApplicationPort,
    feeds: createFeedUseCases({
      queryPort: {
        getAllFeeds,
        getFeedById,
      },
      itemsPort: {
        syncFeedItems,
        getFeedItemChanges,
      },
      commandPort: {
        createFeed: createFeedRequest,
        createInbox,
        shareItem,
        updateFeedUrl,
        deleteFeedById,
        deleteFeedItemById,
      },
      cachePort: {
        read: readFeedItemsCache,
        write: writeFeedItemsCache,
        removeItem: removeCachedFeedItem,
        updateCursor: updateCachedFeedCursor,
        applyChanges: applyCachedFeedChanges,
        delete: deleteFeedItemsCache,
      },
    }),
    preview,
  } as const;
}

export type FeatureUseCases = ReturnType<typeof createFeatureComposition>;
