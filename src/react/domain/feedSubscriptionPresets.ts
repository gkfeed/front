import type { FeedInput } from '../types';
import { hostnameOf, parseUrl } from './feedItemUrls';
import { INBOX_FEED, isInboxFeed } from './inbox';

export const FEED_SUBSCRIPTION_PRESETS = [
  { type: 'shiki:ongoing', url: 'https://shikimori.one/', copyKey: 'shikiOngoing', mark: 'SH' },
  { type: INBOX_FEED.type, url: INBOX_FEED.url, copyKey: 'inbox', mark: 'IN' },
] as const;

export type FeedSubscriptionPresetType = (typeof FEED_SUBSCRIPTION_PRESETS)[number]['type'];

export function getFeedSubscriptionPresetType(
  feed: Pick<FeedInput, 'type' | 'url'>,
): FeedSubscriptionPresetType | null {
  if (isInboxFeed(feed)) return INBOX_FEED.type;
  const type = feed.type.trim();
  if (type !== 'shiki:ongoing') return null;

  const url = parseUrl(feed.url);
  if (!url || (url.protocol !== 'https:' && url.protocol !== 'http:')
    || url.username || url.password || url.port || url.pathname !== '/') return null;
  const hostname = hostnameOf(url);
  return hostname === 'shikimori.one' || hostname === 'shikimori.io' ? type : null;
}
