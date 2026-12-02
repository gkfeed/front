import type { FeedCreationResult, FeedInput, SessionUser } from '../../types';
import { toFeedCreationInput } from '../../domain/feedCreator';
import type { FeedCommandPort } from '../featurePorts';

export function createFeedCommandUseCases(port: FeedCommandPort) {
  function deleteFeedItem(id: number, user: SessionUser | null): Promise<void> {
    return port.deleteFeedItemById(id, user);
  }

  function deleteFeed(id: number, user: SessionUser | null): Promise<void> {
    return port.deleteFeedById(id, user);
  }

  function saveFeed(
    feed: FeedInput,
    user: SessionUser | null,
  ): Promise<FeedCreationResult[]> {
    return port.createFeed(toFeedCreationInput(feed), user);
  }

  return { deleteFeed, deleteFeedItem, saveFeed };
}
