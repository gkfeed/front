import type { FeedCreationInput, FeedInput } from '../types';
import { FEED_CREATION_TYPE_OPTIONS, INSTAGRAM_BOTH } from './feedTypes';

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

export function isFeedFieldValid(feed: FeedInput, field: keyof FeedInput): boolean {
  const value = feed[field].trim();
  if (field === 'type') return isFeedCreationType(value);
  if (field === 'title') return true;

  try {
    const url = new URL(value);
    return VALID_URL_PROTOCOLS.has(url.protocol) && !url.username && !url.password;
  } catch {
    return false;
  }
}

function isFeedCreationType(value: string): boolean {
  return !value || value === INSTAGRAM_BOTH
    || FEED_CREATION_TYPE_OPTIONS.some((option) => option.value === value);
}

export function toFeedCreationInput(feed: FeedInput): FeedCreationInput {
  const url = feed.url.trim();
  const title = feed.title.trim();
  const type = feed.type.trim();
  if (!isFeedCreationType(type)) throw new Error('Unsupported feed type');

  const source = title ? { url, title } : { url };
  if (type === INSTAGRAM_BOTH) return { ...source, types: ['inst', 'stories'] };
  return type ? { ...source, type } : source;
}
