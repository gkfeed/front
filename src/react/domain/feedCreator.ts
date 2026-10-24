import type { FeedCreationInput, FeedInput } from '../types';
import { EPIC_FREE_GAMES_FEED, EPIC_STORE_ORIGIN, FEED_TYPE_OPTIONS, STEAM_WISHLIST_FEED } from '../../../shared/feedTypes';
import { normalizeHostname } from '../../../shared/urlRules';
import { parseUrl } from './feedItemUrls';

// Keep the dev features whose explicit types the production v2 catalog lacks.
const LEGACY_CREATION_TYPES = new Set([EPIC_FREE_GAMES_FEED.type, STEAM_WISHLIST_FEED.type, 'liveball', 'soundcloud']);
export const INSTAGRAM_BOTH = 'inst+stories';
export const FEED_CREATION_TYPE_OPTIONS = FEED_TYPE_OPTIONS.filter(({ value }) => (
  value !== 'author.today' && value !== 'telegram'
));

export function isLegacyCreationType(type: string): boolean {
  return LEGACY_CREATION_TYPES.has(type);
}

export type FeedCreatorFieldConfig = {
  id: keyof FeedInput;
  labelKey: string;
  type: 'select' | 'text' | 'url';
  placeholderKey?: string;
  errorKey: string;
};

export const EMPTY_FEED: FeedInput = {
  title: '',
  type: '',
  url: '',
};

const URL_FIELD: FeedCreatorFieldConfig = {
  id: 'url',
  labelKey: 'creator.url',
  type: 'url',
  errorKey: 'creator.validUrl',
};

export const FEED_CREATOR_FIELDS: readonly FeedCreatorFieldConfig[] = [
  URL_FIELD,
  { id: 'title', labelKey: 'creator.title', type: 'text', placeholderKey: 'creator.titlePlaceholder', errorKey: 'creator.titleRequired' },
  { id: 'type', labelKey: 'creator.type', type: 'select', errorKey: 'creator.typeRequired' },
];

const VALID_URL_PROTOCOLS = new Set(['http:', 'https:']);

function isFeedCreationType(type: string): boolean {
  return !type || type === INSTAGRAM_BOTH
    || FEED_CREATION_TYPE_OPTIONS.some(({ value }) => value === type);
}

export function isFeedFieldValid(feed: FeedInput, field: keyof FeedInput): boolean {
  const value = feed[field].trim();
  if (field === 'type') return isFeedCreationType(value);
  if (field === 'title') return true;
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

export function toFeedCreationInput(feed: FeedInput): FeedCreationInput {
  const { url, title, type } = trimFeed(feed);
  if (!isFeedCreationType(type)) throw new Error('Unsupported feed type');
  const source = title ? { url, title } : { url };
  if (type === INSTAGRAM_BOTH) return { ...source, types: ['inst', 'stories'] };
  return type ? { ...source, type } : source;
}

export function getLegacyFeedTitle(feed: FeedInput): string {
  return (feed.type === 'soundcloud' && getSoundCloudProfileName(feed.url))
    || FEED_CREATION_TYPE_OPTIONS.find(({ value }) => value === feed.type)?.label
    || feed.type;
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

export function isValidFeedUrl(value: string): boolean {
  const url = parseUrl(value);
  return !!url && VALID_URL_PROTOCOLS.has(url.protocol) && !url.username && !url.password;
}
