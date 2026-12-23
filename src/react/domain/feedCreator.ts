import type { FeedCreationInput, FeedInput } from '../types';
import { FEED_TYPE_OPTIONS, GOG_FREE_FEED } from '../../../shared/feedTypes';
import { hostnameOf, parseUrl } from './feedItemUrls';

// These frontend types are absent from the production API creation catalog.
const UNSUPPORTED_CREATION_TYPES = new Set([
  'author.today', 'telegram', 'epic:freegames', 'liveball', 'soundcloud', 'steam:wishlist',
]);

export const INSTAGRAM_BOTH = 'inst+stories';
export const FEED_CREATION_TYPE_OPTIONS = FEED_TYPE_OPTIONS.filter(({ value }) => (
  !UNSUPPORTED_CREATION_TYPES.has(value)
));

export type FeedCreatorFieldConfig = {
  id: keyof FeedInput;
  labelKey: string;
  type: 'select' | 'text' | 'url';
  readOnly?: boolean;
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
const RUTUBE_CHANNEL_PATH = /^(?:channel\/\d+(?:\/videos)?|video\/person\/\d+|u\/[\w-]+(?:\/videos)?)$/;

export function getFixedFeedUrl(type: string): string | undefined {
  return type.trim() === GOG_FREE_FEED.type ? GOG_FREE_FEED.url : undefined;
}

function isFeedCreationType(type: string): boolean {
  return !type || type === INSTAGRAM_BOTH
    || FEED_CREATION_TYPE_OPTIONS.some(({ value }) => value === type);
}

export function isFeedFieldValid(feed: FeedInput, field: keyof FeedInput): boolean {
  const value = feed[field].trim();
  if (field === 'type') return isFeedCreationType(value);
  if (field === 'title') return true;
  return isValidFeedUrl(value, feed.type.trim());
}

export function toFeedCreationInput(feed: FeedInput): FeedCreationInput {
  const url = getFixedFeedUrl(feed.type) ?? feed.url.trim();
  const title = feed.title.trim();
  const type = feed.type.trim();
  if (!isFeedCreationType(type)) throw new Error('Unsupported feed type');
  if (type === 'rutube' && !isValidFeedUrl(url, type)) throw new Error('Invalid RuTube channel URL');
  if (!type || type === 'boosty') {
    const author = getBoostyAuthorName(url);
    if (author) return { url, type: 'boosty', title: title || author };
    if (type === 'boosty') throw new Error('Invalid Boosty author URL');
  }
  const source = title ? { url, title } : { url };
  if (type === INSTAGRAM_BOTH) return { ...source, types: ['inst', 'stories'] };
  return type ? { ...source, type } : source;
}

function getBoostyAuthorName(value: string): string | null {
  // Match the supplied path before URL parsing can remove dot segments or an explicit port.
  return /^https?:\/\/(?:www\.)?boosty\.to\/([a-z0-9_-][a-z0-9_.-]*)\/?(?:[?#].*)?$/i.exec(value)?.[1] ?? null;
}

function isValidFeedUrl(value: string, type: string): boolean {
  if (type === 'boosty') return getBoostyAuthorName(value) !== null;
  const url = parseUrl(value);
  if (!url || !VALID_URL_PROTOCOLS.has(url.protocol) || url.username || url.password) return false;
  if (type !== 'rutube') return true;
  return hostnameOf(url) === 'rutube.ru' && !url.port
    && RUTUBE_CHANNEL_PATH.test(url.pathname.replace(/^\/+|\/+$/g, ''));
}

const INSTAGRAM_RESERVED_PATHS = new Set([
  'accounts', 'direct', 'explore', 'p', 'reel', 'reels', 'stories', 'tv',
]);

export function instagramProfileTitle(url: URL): string | null {
  if (hostnameOf(url) !== 'instagram.com' || url.port) return null;
  const username = /^\/([a-z0-9._]{1,30})\/?$/i.exec(url.pathname)?.[1];
  return username && !INSTAGRAM_RESERVED_PATHS.has(username.toLowerCase()) ? username : null;
}

export function inferFeedTitleFromUrl(url: URL): string {
  if (hostnameOf(url) === 'soundcloud.com') {
    const profile = /^\/([\w-]+)(?:\/tracks)?\/?$/.exec(url.pathname)?.[1];
    if (profile) return profile;
  }
  const segment = url.pathname.split('/').filter(Boolean).at(-1);
  try {
    const raw = segment
      ? decodeURIComponent(segment).replace(/^@/, '').replace(/\.[a-z0-9]{2,5}$/i, '')
      : hostnameOf(url).split('.')[0];
    const title = raw.replace(/[-_]+/g, ' ').trim();
    return title.charAt(0).toUpperCase() + title.slice(1);
  } catch {
    return '';
  }
}
