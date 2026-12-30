import type { Feed, FeedCreationResult, FeedItem, ItemDelivery } from '../types';
import type { ItemChangesPage } from '../domain/itemSync';
import { getObjectProperty } from '../unknownObject';
import { isFeedErrorLink } from '../domain/feedItemUrls';
import { normalizeExternalText } from '../../../shared/text';
import { normalizeShikimoriAnimeUrl, normalizeVkWallPostUrl } from '../../../shared/urlRules';

export function parseFeeds(value: unknown): Feed[] {
  if (Array.isArray(value) && value.every(isFeed)) return value;
  throw new Error('Invalid API response');
}

export function parseFeedCreationResults(value: unknown): FeedCreationResult[] {
  const results = getObjectProperty(value, 'results');
  if (Array.isArray(results) && results.length > 0 && results.every(isFeedCreationResult)) {
    return results;
  }
  throw new Error('Invalid API response');
}

export function parseFeedCreationResult(value: unknown): FeedCreationResult {
  if (isFeedCreationResult(value)) return value;
  throw new Error('Invalid API response');
}

function isFeedCreationResult(value: unknown): value is FeedCreationResult {
  const item = getObjectProperty(value, 'item');
  const userId = getObjectProperty(item, 'userid');
  return typeof getObjectProperty(value, 'created') === 'boolean'
    && isFeed(item)
    && typeof userId === 'number'
    && Number.isSafeInteger(userId)
    && userId >= 0;
}

export type ItemsSyncPage = {
  items: FeedItem[];
  nextCursor: string;
  hasMore: boolean;
  syncCursor: string;
};

export function parseItemsSyncPage(value: unknown): ItemsSyncPage {
  const items = getObjectProperty(value, 'items');
  const nextCursor = getObjectProperty(value, 'next_cursor');
  const syncCursor = getObjectProperty(value, 'sync_cursor');
  const hasMore = getObjectProperty(value, 'has_more');
  if (!Array.isArray(items) || !items.every(isFeedItem)
    || typeof nextCursor !== 'string' || typeof syncCursor !== 'string' || !syncCursor
    || typeof hasMore !== 'boolean' || (hasMore && !nextCursor)) {
    throw new Error('Invalid API response');
  }
  return { items: normalizeItems(items), nextCursor, syncCursor, hasMore };
}

export function parseItemChangesPage(value: unknown): ItemChangesPage {
  const upserted = getObjectProperty(value, 'upserted');
  const deletedIds = getObjectProperty(value, 'deleted_ids');
  const nextCursor = getObjectProperty(value, 'next_cursor');
  const hasMore = getObjectProperty(value, 'has_more');
  if (!Array.isArray(upserted) || !upserted.every(isFeedItem)
    || !Array.isArray(deletedIds) || !deletedIds.every((id) => Number.isSafeInteger(id) && id > 0)
    || typeof nextCursor !== 'string' || !nextCursor || typeof hasMore !== 'boolean') {
    throw new Error('Invalid API response');
  }
  return {
    upserted: normalizeItems(upserted),
    deletedIds: [...deletedIds, ...upserted.filter((item) => !item.link).map((item) => item.id)],
    nextCursor,
    hasMore,
  };
}

function normalizeItems(items: ApiFeedItem[]): FeedItem[] {
  return items
    .filter((item) => Boolean(item.link))
    .map((item) => ({
      id: item.id,
      feedId: item.feed_id,
      link: normalizeVkWallPostUrl(normalizeShikimoriAnimeUrl(item.link)),
      title: normalizeExternalText(item.title),
      text: normalizeExternalText(item.text),
      ...(isFeedErrorLink(item.link) && isDateString(item.date) ? { failedAt: item.date } : {}),
      ...(item.delivery ? { delivery: toItemDelivery(item.delivery) } : {}),
    }));
}

function toItemDelivery(delivery: ApiItemDelivery): ItemDelivery {
  const note = delivery.note?.trim();
  return {
    id: delivery.delivery_id,
    senderUserId: delivery.sender_user_id,
    createdAt: delivery.created_at,
    ...(note ? { note } : {}),
  };
}

function isFeed(value: unknown): value is Feed {
  const id = getObjectProperty(value, 'id');
  const title = getObjectProperty(value, 'title');
  const type = getObjectProperty(value, 'type');
  const url = getObjectProperty(value, 'url');

  return typeof id === 'number'
    && Number.isSafeInteger(id)
    && id > 0
    && [title, type, url].every((field) => typeof field === 'string');
}

type ApiItemDelivery = {
  delivery_id: string;
  sender_user_id: number;
  note?: string | null;
  created_at: string;
};

type ApiFeedItem = {
  id: number;
  feed_id: number;
  link: string;
  title: string;
  text: string;
  date?: unknown;
  delivery?: ApiItemDelivery | null;
};

function isDateString(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

function isItemDelivery(value: unknown): value is ApiItemDelivery {
  const id = getObjectProperty(value, 'delivery_id');
  const senderId = getObjectProperty(value, 'sender_user_id');
  const note = getObjectProperty(value, 'note');
  const createdAt = getObjectProperty(value, 'created_at');
  return typeof id === 'string' && id.length > 0
    && typeof senderId === 'number' && Number.isSafeInteger(senderId) && senderId > 0
    && (note === undefined || note === null || typeof note === 'string')
    && isDateString(createdAt);
}

function isFeedItem(value: unknown): value is ApiFeedItem {
  const id = getObjectProperty(value, 'id');
  const feedId = getObjectProperty(value, 'feed_id');
  const link = getObjectProperty(value, 'link');
  const title = getObjectProperty(value, 'title');
  const itemText = getObjectProperty(value, 'text');
  const delivery = getObjectProperty(value, 'delivery');

  return typeof id === 'number'
    && Number.isSafeInteger(id)
    && id > 0
    && typeof feedId === 'number'
    && Number.isSafeInteger(feedId)
    && feedId > 0
    && [link, title, itemText].every((field) => typeof field === 'string')
    && (delivery === undefined || delivery === null || isItemDelivery(delivery));
}
