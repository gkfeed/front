import type { TFunction } from 'i18next';

import { isInboxFeed, INBOX_FEED } from '../domain/inbox';
import type { Feed } from '../types';

// Only catalog labels are translatable. Feed titles belong to the user.
const labelKeys = new Map([
  ['Web', 'feedTypes.web'],
  ['Website', 'feedTypes.website'],
  ['Short video', 'feedTypes.shortVideo'],
  ['Spotify artist', 'feedTypes.spotifyArtist'],
  ['Spotify playlist', 'feedTypes.spotifyPlaylist'],
  ['Instagram stories', 'feedTypes.instagramStories'],
  ['Rezka collection', 'feedTypes.rezkaCollection'],
  ['Shiki ongoing', 'feedTypes.shikiOngoing'],
  ['Steam Wishlist', 'feedTypes.steamWishlist'],
  ['Epic Games Store free games', 'feedTypes.epicFreeGames'],
  ['GOG giveaways', 'feedTypes.gogGiveaways'],
  [INBOX_FEED.title, 'creator.presets.inbox.title'],
]);

export function feedTypeLabel(label: string, t: TFunction): string {
  const key = labelKeys.get(label);
  return key ? t(key) : label;
}

export function feedDisplayTitle(feed: Pick<Feed, 'type' | 'title'>, t: TFunction): string {
  return isInboxFeed(feed) && feed.title === INBOX_FEED.title ? t('creator.presets.inbox.title') : feed.title;
}
