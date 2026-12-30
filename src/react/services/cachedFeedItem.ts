import type { FeedItem, ItemDelivery } from '../types';

export function isCachedFeedItem(value: unknown): value is FeedItem {
  if (typeof value !== 'object' || value === null) return false;
  const item = value as Partial<FeedItem>;
  return typeof item.id === 'number'
    && Number.isSafeInteger(item.id)
    && typeof item.feedId === 'number'
    && Number.isSafeInteger(item.feedId)
    && typeof item.link === 'string'
    && typeof item.title === 'string'
    && typeof item.text === 'string'
    && (item.failedAt === undefined
      || (typeof item.failedAt === 'string' && Number.isFinite(Date.parse(item.failedAt))))
    && (item.delivery === undefined || isCachedDelivery(item.delivery));
}

function isCachedDelivery(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false;
  const delivery = value as Partial<ItemDelivery>;
  return typeof delivery.id === 'string'
    && Number.isSafeInteger(delivery.senderUserId)
    && typeof delivery.createdAt === 'string' && Number.isFinite(Date.parse(delivery.createdAt))
    && (delivery.note === undefined || typeof delivery.note === 'string');
}
