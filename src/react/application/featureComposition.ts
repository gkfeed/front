import { createFeedUseCases } from '../features/feeds/feedUseCases';
import type { AuthApplicationPort, LiveUseCases } from '../features/featurePorts';
import { createPreviewUseCases } from '../features/preview/previewUseCases';
import {
  createFeed as createFeedRequest,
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
import { getArticle, getArticleSummary } from '../services/article';
import { fetchTikTokComments } from '../services/tiktokComments';
import { fetchYoutubeComments } from '../services/youtubeComments';
import { fetchYoutubeTimecodes } from '../services/youtubeTimecodes';
import { getLiveTwitchItems } from '../services/twitch';
import {
  deleteFeedItemsCache,
  readFeedItemsCache,
  removeCachedFeedItem,
  updateCachedFeedCursor,
  applyCachedFeedChanges,
  writeFeedItemsCache,
} from '../services/feedItemsCache';

export function createFeatureComposition() {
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
    live: {
      loadLiveTwitchItems: getLiveTwitchItems,
    } satisfies LiveUseCases,
    preview: createPreviewUseCases({
      getArticle,
      getArticleSummary,
      fetchTikTokComments,
      fetchYoutubeComments,
      fetchYoutubeTimecodes,
      getOpenGraphPreview,
      loadRemotePreview: loadRemotePreviewRequest,
      reprioritizeRemotePreview,
      getCachedRemotePreview,
    }),
  } as const;
}

export type FeatureUseCases = ReturnType<typeof createFeatureComposition>;
