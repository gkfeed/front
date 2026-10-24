import type { SessionUser, Feed, FeedCreationInput, FeedCreationResult, FeedInput } from '../types';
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
import { parseFeedCreationResults, parseFeeds } from './feedSchemas';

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

export async function deleteFeedById(id: number, user: SessionUser | null): Promise<void> {
  requireSessionUser(user);
  await request(endpoint(`delete?id=${id}`), {
    method: 'DELETE',
  });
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

export async function createLegacyFeed(feed: FeedInput, user: SessionUser | null): Promise<FeedCreationResult[]> {
  requireSessionUser(user);
  const result = await requestJson(endpoint('add'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(feed),
  });
  return parseFeedCreationResults({ results: [result] });
}
