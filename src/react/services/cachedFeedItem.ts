import type { FeedItem } from '../types';

export function isCachedFeedItem(value: unknown): value is FeedItem {
  if (typeof value !== 'object' || value === null) return false;
  const item = value as Partial<FeedItem>;
  return typeof item.id === 'number'
    && Number.isSafeInteger(item.id)
    && typeof item.feedId === 'number'
    && Number.isSafeInteger(item.feedId)
    && typeof item.link === 'string'
    && typeof item.title === 'string'
    && typeof item.text === 'string';
}
