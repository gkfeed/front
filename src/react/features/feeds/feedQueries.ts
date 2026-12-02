import type { SessionUser, Feed } from '../../types';
import type { FeedQueryPort } from '../featurePorts';

export function createFeedQueryUseCases(port: FeedQueryPort) {
  async function loadFeeds(
    user: SessionUser | null,
    signal?: AbortSignal,
  ): Promise<Feed[]> {
    return port.getAllFeeds(user, signal);
  }

  async function loadFeed(
    id: number | null,
    user: SessionUser | null,
    signal?: AbortSignal,
  ): Promise<Feed> {
    if (id === null) throw new FeedNotFoundError();

    const feed = await port.getFeedById(id, user, signal);
    if (!feed) throw new FeedNotFoundError();
    return feed;
  }

  function isFeedNotFoundError(error: unknown): boolean {
    return error instanceof FeedNotFoundError;
  }

  return { isFeedNotFoundError, loadFeed, loadFeeds };
}

export class FeedNotFoundError extends Error {
  constructor() {
    super('Feed not found');
    this.name = 'FeedNotFoundError';
  }
}
