import { createFeedUseCases } from '../features/feeds/feedUseCases';
import type { AuthApplicationPort } from '../features/featurePorts';
import {
  createFeed as createFeedRequest,
  createFeedFromUrl as createFeedFromUrlRequest,
  deleteFeedById,
  deleteFeedItemById,
  getAllFeeds,
  getFeedById,
  getFeedItems,
} from '../services/feeds';
import { getFeedItemChanges } from '../services/feedItems';
import * as auth from '../services/auth';
import { loadRemotePreview as loadRemotePreviewRequest, reprioritizeRemotePreview, getCachedRemotePreview } from '../services/remotePreview';
import { getOpenGraphPreview } from '../services/openGraph';
import { getFeedTypeSuggestion } from '../services/feedTypeSuggestion';
import { resolveYoutubeChannel } from '../services/youtubeChannel';
import { getArticle, getArticleSummary } from '../services/article';
import { fetchTikTokComments } from '../services/tiktokComments';
import { fetchYoutubeComments } from '../services/youtubeComments';
import { fetchYoutubeTimecodes } from '../services/youtubeTimecodes';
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
        syncFeedItems: async (user, signal, onProgress, initialPageSize) => {
          const items = await getFeedItems(user, undefined, signal, onProgress, initialPageSize);
          return { items, cursor: items.syncCursor ?? '' };
        },
        getFeedItemChanges,
      },
      commandPort: {
        createFeed: createFeedRequest,
        createFeedFromUrl: createFeedFromUrlRequest,
        deleteFeedById,
        deleteFeedItemById,
      },
      metadataPort: { getOpenGraphPreview, getFeedTypeSuggestion, resolveYoutubeChannel },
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
