import type { SessionUser, Feed, FeedInput, FeedLazyInput } from '../types';
import {
  endpoint,
  postJson,
  request,
  requestJson,
  requireSessionUser,
} from './apiClient';
import { parseFeeds } from './feedSchemas';

export { getFeedItems, type FeedItemsProgress } from './feedItems';

export { ApiError } from './apiClient';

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

export async function createFeed(feed: FeedInput, user: SessionUser | null): Promise<void> {
  await postJson('add', feed, user);
}

export async function createFeedFromUrl(feed: FeedLazyInput, user: SessionUser | null): Promise<void> {
  await postJson('add_lazy', feed, user);
}
