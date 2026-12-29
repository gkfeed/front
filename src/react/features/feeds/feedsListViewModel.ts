import { getFeedTypeLabel } from '../../../../shared/feedTypes';
import type { Feed } from '../../types';

export function filterFeeds(feeds: readonly Feed[], normalizedQuery: string, displayTitle?: (feed: Feed) => string): Feed[] {
  if (!normalizedQuery) return [...feeds];

  return feeds.filter((feed) => (
    `${feed.title} ${feed.type} ${feed.url}`.toLowerCase().includes(normalizedQuery)
    || displayTitle?.(feed).toLowerCase().includes(normalizedQuery)
  ));
}

const platformNames = new Map([
  ['inbox', 'Inbox'], ['rss', 'RSS'], ['youtube', 'YouTube'],
  ['instagram', 'Instagram'], ['stories', 'Instagram'], ['twitter', 'X'],
  ['spoti', 'Spotify'], ['spoti:playlist', 'Spotify'], ['shiki:ongoing', 'Shiki'],
  ['rezka:collection', 'Rezka'], ['steam:wishlist', 'Steam'],
  ['epic:freegames', 'Epic Games'], ['gog:free', 'GOG'],
]);

export function feedPlatform(feed: Feed) {
  const type = feed.type.trim().toLowerCase();
  return platformNames.get(type) ?? getFeedTypeLabel(type);
}

export function countPlatforms(feeds: readonly Feed[]) {
  const counts = new Map<string, number>();
  for (const feed of feeds) {
    const platform = feedPlatform(feed);
    counts.set(platform, (counts.get(platform) ?? 0) + 1);
  }
  return [...counts];
}
