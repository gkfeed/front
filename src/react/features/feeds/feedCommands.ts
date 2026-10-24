import type { FeedCreationResult, FeedInput, SessionUser } from '../../types';
import { getLegacyFeedTitle, isLegacyCreationType, toFeedCreationInput, trimFeed } from '../../domain/feedCreator';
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
    const trimmed = trimFeed(feed);
    if (isLegacyCreationType(trimmed.type)) {
      return port.createLegacyFeed({ ...trimmed, title: trimmed.title || getLegacyFeedTitle(trimmed) }, user);
    }
    return port.createFeed(toFeedCreationInput(trimmed), user);
  }

  return { deleteFeed, deleteFeedItem, saveFeed };
}
