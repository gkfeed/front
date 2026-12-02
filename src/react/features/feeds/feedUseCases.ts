import type {
  FeedItemsCachePort,
  FeedCommandPort,
  FeedItemsPort,
  FeedQueryPort,
} from '../featurePorts';
import { createFeedCommandUseCases } from './feedCommands';
import { createFeedItemsLoader } from './feedItemsLoader';
import { createFeedQueryUseCases, FeedNotFoundError } from './feedQueries';

export type FeedUseCaseDependencies = {
  queryPort: FeedQueryPort;
  itemsPort: FeedItemsPort;
  commandPort: FeedCommandPort;
  cachePort?: FeedItemsCachePort;
};

/** Composes feed queries, commands, and item loading into the feature contract. */
export function createFeedUseCases({
  queryPort,
  itemsPort,
  commandPort,
  cachePort,
}: FeedUseCaseDependencies) {
  const feedItems = createFeedItemsLoader(itemsPort, cachePort);

  return {
    ...createFeedQueryUseCases(queryPort),
    ...createFeedCommandUseCases(commandPort),
    invalidateFeedItemsCache: feedItems.invalidate,
    removeFeedItemFromCache: feedItems.remove,
    loadFeedItems: feedItems.load,
  };
}

export { FeedNotFoundError };
