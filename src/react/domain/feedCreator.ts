import type { FeedCreationInput, FeedInput } from '../types';
import { FEED_TYPE_OPTIONS, GOG_FREE_FEED } from '../../../shared/feedTypes';
import { parseUrl } from './feedItemUrls';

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
  placeholderKey?: string;
  errorKey: string;
  readOnly?: boolean;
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
  return isValidFeedUrl(value);
}

export function toFeedCreationInput(feed: FeedInput): FeedCreationInput {
  const type = feed.type.trim();
  if (!isFeedCreationType(type)) throw new Error('Unsupported feed type');
  const url = getFixedFeedUrl(type) ?? feed.url.trim();
  const title = feed.title.trim();
  const source = title ? { url, title } : { url };
  if (type === INSTAGRAM_BOTH) return { ...source, types: ['inst', 'stories'] };
  return type ? { ...source, type } : source;
}

export function getFixedFeedUrl(type: string): string | undefined {
  return type === GOG_FREE_FEED.type ? GOG_FREE_FEED.url : undefined;
}

function isValidFeedUrl(value: string): boolean {
  const url = parseUrl(value);
  return !!url && VALID_URL_PROTOCOLS.has(url.protocol) && !url.username && !url.password;
}
