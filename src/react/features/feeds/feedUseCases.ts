import { toFeedCreationInput } from '../../domain/feedCreator';
import { isInboxFeed } from '../../domain/inbox';
import type { FeedInput, SessionUser } from '../../types';
import type {
  FeedItemsCachePort,
  FeedCommandPort,
  FeedItemsPort,
  FeedQueryPort,
} from '../featurePorts';
import { createFeedItemsLoader } from './feedItemsLoader';

export type FeedUseCaseDependencies = {
  queryPort: FeedQueryPort;
  itemsPort: FeedItemsPort;
  commandPort: FeedCommandPort;
  cachePort?: FeedItemsCachePort;
};

class FeedNotFoundError extends Error {
  constructor() {
    super('Feed not found');
    this.name = 'FeedNotFoundError';
  }
}

export function createFeedUseCases({
  queryPort,
  itemsPort,
  commandPort,
  cachePort,
}: FeedUseCaseDependencies) {
  const feedItems = createFeedItemsLoader(itemsPort, cachePort);

  return {
    async loadFeeds(user: SessionUser | null, signal?: AbortSignal) {
      return queryPort.getAllFeeds(user, signal);
    },
    async loadFeed(id: number | null, user: SessionUser | null, signal?: AbortSignal) {
      if (id === null) throw new FeedNotFoundError();
      const feed = await queryPort.getFeedById(id, user, signal);
      if (!feed) throw new FeedNotFoundError();
      return feed;
    },
    isFeedNotFoundError: (error: unknown) => error instanceof FeedNotFoundError,
    async saveFeed(feed: FeedInput, user: SessionUser | null) {
      return isInboxFeed(feed)
        ? [await commandPort.createInbox(user)]
        : commandPort.createFeed(toFeedCreationInput(feed), user);
    },
    shareItem: commandPort.shareItem,
    updateFeedUrl: commandPort.updateFeedUrl,
    deleteFeed: commandPort.deleteFeedById,
    async deleteFeedItem(id: number, user: SessionUser | null) {
      await commandPort.deleteFeedItemById(id, user);
      feedItems.remove(user, id);
    },
    invalidateFeedItemsCache: feedItems.invalidate,
    loadFeedItems: feedItems.load,
  };
}
