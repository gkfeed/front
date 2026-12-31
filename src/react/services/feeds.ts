import type { SessionUser, Feed, FeedCreationInput, FeedCreationResult } from '../types';
import { getObjectProperty } from '../unknownObject';
import { isAbortError } from '../platform/requestTimeout';
import {
  endpoint,
  ApiError,
  v2Endpoint,
  request,
  requestJson,
  requireSessionUser,
} from './apiClient';
import { INBOX_FEED } from '../domain/inbox';
import { parseFeedCreationResult, parseFeedCreationResults, parseFeeds } from './feedSchemas';

export { getFeedItems } from './feedItems';

export async function getAllFeeds(user: SessionUser | null, signal?: AbortSignal): Promise<Feed[]> {
  requireSessionUser(user);
  const response = await requestJson(endpoint('list'), {
    ...(signal ? { signal } : {}),
  });
  return parseFeeds(response);
}

export async function getFeedById(
  id: number,
  user: SessionUser | null,
  signal?: AbortSignal,
): Promise<Feed | undefined> {
  return (await getAllFeeds(user, signal)).find((feed) => feed.id === id);
}

export async function deleteFeedItemById(id: number, user: SessionUser | null): Promise<void> {
  requireSessionUser(user);
  await request(endpoint(`items/${id}`), {
    method: 'DELETE',
  });
}

/** Returns every subscription the API changed: Instagram posts and stories of one profile move together. */
export async function updateFeedUrl(id: number, url: string, user: SessionUser | null): Promise<Feed[]> {
  requireSessionUser(user);
  return parseFeeds(await requestJson(v2Endpoint(`feeds/${id}`), {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  }));
}

export async function deleteFeedById(id: number, user: SessionUser | null): Promise<void> {
  requireSessionUser(user);
  await request(endpoint(`delete?id=${id}`), {
    method: 'DELETE',
  });
}

/** Creates the user's Inbox or returns the existing one. v2 creation needs a source URL. */
export async function createInbox(user: SessionUser | null): Promise<FeedCreationResult> {
  requireSessionUser(user);
  return parseFeedCreationResult(await requestJson(endpoint('add'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(INBOX_FEED),
  }));
}

export class FeedCreationError extends ApiError {
  constructor(message: string, status: number, readonly code?: string) {
    super(message, status);
    this.name = 'FeedCreationError';
  }
}

export async function createFeed(
  feed: FeedCreationInput,
  user: SessionUser | null,
): Promise<FeedCreationResult[]> {
  requireSessionUser(user);
  const response = await requestJson(v2Endpoint('feeds'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(feed),
  }, {
    // The API allows 15 seconds for detection and metadata resolution.
    timeoutMs: 20_000,
    createHttpError: async (status, response) => {
      const body: unknown = await response.json().catch((error: unknown) => {
        if (isAbortError(error)) throw error;
        return null;
      });
      const error = getObjectProperty(body, 'error');
      const code = getObjectProperty(error, 'code');
      const message = getObjectProperty(error, 'message');
      return new FeedCreationError(
        typeof message === 'string' ? message : `Request failed with ${status}`,
        status,
        typeof code === 'string' ? code : undefined,
      );
    },
  });
  return parseFeedCreationResults(response);
}
