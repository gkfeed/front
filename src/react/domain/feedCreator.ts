import type { FeedInput } from '../types';
import { EPIC_FREE_GAMES_FEED, EPIC_STORE_ORIGIN, STEAM_WISHLIST_FEED } from '../../../shared/feedTypes';
import { normalizeHostname } from '../../../shared/urlRules';
import { parseYoutubeChannelUrl, permanentYoutubeChannelUrl } from '../../../shared/youtubeChannel';
import { parseUrl } from './feedItemUrls';
import { LIVEBALL_FEED } from './feedSubscriptionPresets';

export type FeedCreatorMode = 'lazy' | 'extended';

export type FeedTypeDetectionStatus =
  | { state: 'idle' | 'detecting' | 'error' | 'uncertain' }
  | { state: 'success'; confidence: number };

export type FeedCreatorFieldConfig = {
  id: keyof FeedInput;
  labelKey: string;
  type: 'select' | 'text' | 'url';
  placeholderKey?: string;
  errorKey: string;
};

export const EMPTY_FEED: FeedInput = {
  title: '',
  type: 'web',
  url: '',
};

const URL_FIELD: FeedCreatorFieldConfig = {
  id: 'url',
  labelKey: 'creator.url',
  type: 'url',
  errorKey: 'creator.validUrl',
};

export const FEED_CREATOR_FIELDS: Readonly<Record<FeedCreatorMode, readonly FeedCreatorFieldConfig[]>> = {
  lazy: [URL_FIELD],
  extended: [
    URL_FIELD,
    { id: 'title', labelKey: 'creator.title', type: 'text', placeholderKey: 'creator.titlePlaceholder', errorKey: 'creator.titleRequired' },
    { id: 'type', labelKey: 'creator.type', type: 'select', errorKey: 'creator.typeRequired' },
  ],
};

const VALID_URL_PROTOCOLS = new Set(['http:', 'https:']);
const INSTAGRAM_RESERVED_PATHS = new Set([
  'accounts',
  'direct',
  'explore',
  'p',
  'reel',
  'reels',
  'stories',
  'tv',
]);
const INSTAGRAM_USERNAME = /^[a-z0-9._]{1,30}$/i;

export function getFeedCreatorFields(mode: FeedCreatorMode): readonly FeedCreatorFieldConfig[] {
  return FEED_CREATOR_FIELDS[mode];
}

export function isFeedFieldValid(feed: FeedInput, field: keyof FeedInput): boolean {
  const value = feed[field].trim();
  if (!value) return false;

  if (field !== 'url') return true;
  if (feed.type === 'soundcloud') return getSoundCloudProfileName(value) !== null;
  if (feed.type === STEAM_WISHLIST_FEED.type) return getSteamWishlistUrlKind(value) !== null;
  return isValidFeedUrl(value);
}

export function getEpicFreeGamesFeed(value: string) {
  const url = parseUrl(value);
  if (url?.origin !== EPIC_STORE_ORIGIN || url.username || url.password) return null;

  const canonicalUrl = url.origin + url.pathname.replace(/\/$/, '');
  return canonicalUrl === EPIC_FREE_GAMES_FEED.url ? EPIC_FREE_GAMES_FEED : null;
}

export function getSteamWishlistFeed(value: string): FeedInput | null {
  if (getSteamWishlistUrlKind(value) !== 'wishlist') return null;
  return { ...STEAM_WISHLIST_FEED, url: value.trim() };
}

function getSteamWishlistUrlKind(value: string): 'wishlist' | 'profile' | null {
  const url = parseUrl(value);
  if (!url || url.username || url.password) return null;

  if (url.origin === 'https://store.steampowered.com'
    && /^\/wishlist\/profiles\/[0-9]{17}\/?$/.test(url.pathname)) return 'wishlist';
  if (url.origin === 'https://steamcommunity.com'
    && /^\/profiles\/[0-9]{17}(?:\/wishlist)?\/?$/.test(url.pathname)) return 'profile';
  return null;
}

export function trimFeed(feed: FeedInput): FeedInput {
  const type = feed.type.trim();
  return {
    title: feed.title.trim(),
    type,
    url: type === EPIC_FREE_GAMES_FEED.type ? EPIC_FREE_GAMES_FEED.url : feed.url.trim(),
  };
}

export function normalizeLazyFeedUrl(value: string): string {
  const trimmed = value.trim();
  const channel = parseYoutubeChannelUrl(trimmed);
  return channel?.channelId ? permanentYoutubeChannelUrl(channel.channelId, channel.tab) : trimmed;
}

export function inferFeedSourceFromLazyUrl(value: string): Pick<FeedInput, 'type' | 'url'> | null {
  const url = normalizeLazyFeedUrl(value);

  if (parseYoutubeChannelUrl(url)?.channelId) return { type: 'yt', url };
  if (getSoundCloudProfileName(url)) return { type: 'soundcloud', url };
  try {
    const parsed = new URL(url);
    if (VALID_URL_PROTOCOLS.has(parsed.protocol) && parsed.hostname.toLowerCase() === 't.me'
      && !parsed.username && !parsed.password && !parsed.port
      && /^\/[a-z0-9_]{5,32}\/?$/i.test(parsed.pathname)) {
      return { type: 'telegram', url };
    }
    if (VALID_URL_PROTOCOLS.has(parsed.protocol)
      && normalizeHostname(parsed.hostname) === 'liveball.sx'
      && !parsed.username && !parsed.password && !parsed.port
      && parsed.pathname === '/') {
      return { type: LIVEBALL_FEED.type, url: LIVEBALL_FEED.url };
    }
  } catch {
    return null;
  }
  return null;
}

export function inferFeedTitleFromUrl(value: string): string | null {
  const profileName = inferInstagramFeedTitleFromUrl(value) ?? getSoundCloudProfileName(value);
  if (profileName) return profileName;

  try {
    const url = new URL(value);
    const lastPathSegment = url.pathname.split('/').filter(Boolean).at(-1);
    const rawTitle = lastPathSegment
      ? decodeURIComponent(lastPathSegment).replace(/^@/, '').replace(/\.[a-z0-9]{2,5}$/i, '')
      : normalizeHostname(url.hostname).split('.')[0];
    const title = rawTitle.replace(/[-_]+/g, ' ').trim();
    return title ? title.charAt(0).toUpperCase() + title.slice(1) : null;
  } catch {
    return null;
  }
}

export function getSoundCloudProfileName(value: string): string | null {
  try {
    const url = new URL(value);
    if (!VALID_URL_PROTOCOLS.has(url.protocol)
      || normalizeHostname(url.hostname) !== 'soundcloud.com'
      || url.username
      || url.password
      || url.port) return null;

    return url.pathname.match(/^\/([\w-]+)(?:\/tracks)?\/?$/)?.[1] ?? null;
  } catch {
    return null;
  }
}

export function inferInstagramFeedTitleFromUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (!VALID_URL_PROTOCOLS.has(url.protocol)
      || normalizeHostname(url.hostname) !== 'instagram.com'
      || url.username
      || url.password
      || url.port) return null;

    const pathSegments = url.pathname.split('/').filter(Boolean);
    if (pathSegments.length !== 1) return null;

    const username = decodeURIComponent(pathSegments[0]);
    return INSTAGRAM_USERNAME.test(username)
      && !INSTAGRAM_RESERVED_PATHS.has(username.toLowerCase())
      ? username
      : null;
  } catch {
    return null;
  }
}

export function normalizeInstagramFeedUrl(value: string): string {
  const username = inferInstagramFeedTitleFromUrl(value);
  if (!username) return value;

  const url = new URL(value);
  url.pathname = `/${username}`;
  url.search = '';
  url.hash = '';
  return url.href;
}

export function isValidFeedUrl(value: string): boolean {
  try {
    return VALID_URL_PROTOCOLS.has(new URL(value).protocol);
  } catch {
    return false;
  }
}
