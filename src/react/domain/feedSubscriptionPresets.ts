import { EPIC_FREE_GAMES_FEED, STEAM_WISHLIST_FEED, type FeedType } from '../../../shared/feedTypes';
import type { FeedInput } from '../types';
import { hostnameOf, parseUrl } from './feedItemUrls';

export const LIVEBALL_FEED = {
  type: 'liveball',
  title: 'Liveball',
  url: 'https://liveball.sx/',
} as const;

export const FEED_SUBSCRIPTION_PRESETS = [
  { type: EPIC_FREE_GAMES_FEED.type, url: EPIC_FREE_GAMES_FEED.url, copyKey: 'epicFreeGames', mark: 'EP' },
  { type: LIVEBALL_FEED.type, url: LIVEBALL_FEED.url, copyKey: 'liveball', mark: 'LB' },
  { type: 'shiki:ongoing', url: 'https://shikimori.one/', copyKey: 'shikiOngoing', mark: 'SH' },
  { type: STEAM_WISHLIST_FEED.type, url: '', copyKey: 'steamWishlist', mark: 'SW' },
] as const satisfies readonly { type: FeedType; url: string; copyKey: string; mark: string }[];

export type FeedSubscriptionPresetType = Exclude<(typeof FEED_SUBSCRIPTION_PRESETS)[number], { url: '' }>['type'];

export function getFeedSubscriptionPresetType(
  feed: Pick<FeedInput, 'type' | 'url'>,
): FeedSubscriptionPresetType | null {
  const type = feed.type.trim();
  // These two parsers use a fixed source, regardless of the stored URL.
  if (type === EPIC_FREE_GAMES_FEED.type || type === LIVEBALL_FEED.type) return type;
  if (type !== 'shiki:ongoing') return null;

  const url = parseUrl(feed.url);
  if (!url || (url.protocol !== 'https:' && url.protocol !== 'http:')
    || url.username || url.password || url.port || url.pathname !== '/') return null;
  const hostname = hostnameOf(url);
  return hostname === 'shikimori.one' || hostname === 'shikimori.io' ? type : null;
}
