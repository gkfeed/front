import { describe, expect, it } from 'vitest';

import { EMPTY_FEED, FEED_CREATION_TYPE_OPTIONS, isFeedFieldValid, toFeedCreationInput } from './feedCreator';
import { FEED_TYPE_OPTIONS } from '../../../shared/feedTypes';

describe('feed creator domain', () => {
  it('requires an HTTP(S) URL and allows missing metadata', () => {
    expect(isFeedFieldValid(EMPTY_FEED, 'title')).toBe(true);
    expect(isFeedFieldValid(EMPTY_FEED, 'type')).toBe(true);
    expect(isFeedFieldValid(EMPTY_FEED, 'url')).toBe(false);
    expect(isFeedFieldValid({ ...EMPTY_FEED, url: 'https://example.com/feed.xml' }, 'url')).toBe(true);
    expect(isFeedFieldValid({ ...EMPTY_FEED, url: 'ftp://example.com/feed.xml' }, 'url')).toBe(false);
    expect(isFeedFieldValid({ ...EMPTY_FEED, url: 'javascript:alert(1)' }, 'url')).toBe(false);
    expect(isFeedFieldValid({ ...EMPTY_FEED, url: 'https://user:pass@example.com/' }, 'url')).toBe(false);
  });

  it('keeps explicit metadata and omits missing fields for API detection', () => {
    expect(toFeedCreationInput({ title: '  News ', type: ' yt ', url: ' https://example.com ' }))
      .toEqual({ title: 'News', type: 'yt', url: 'https://example.com' });
    expect(toFeedCreationInput({ ...EMPTY_FEED, title: ' My title ', url: 'https://instagram.com/example' }))
      .toEqual({ title: 'My title', url: 'https://instagram.com/example' });
    expect(toFeedCreationInput({ ...EMPTY_FEED, type: 'inst', url: 'https://instagram.com/example' }))
      .toEqual({ type: 'inst', url: 'https://instagram.com/example' });
  });

  it.each(['author.today', 'telegram', 'epic:freegames', 'liveball', 'soundcloud', 'steam:wishlist'])('excludes %s from creation and retains its saved-feed metadata', (type) => {
    expect(FEED_CREATION_TYPE_OPTIONS.map(({ value }) => value)).not.toContain(type);
    expect(FEED_TYPE_OPTIONS.some(({ value }) => value === type)).toBe(true);
    expect(isFeedFieldValid({ ...EMPTY_FEED, type }, 'type')).toBe(false);
    expect(() => toFeedCreationInput({ ...EMPTY_FEED, type })).toThrow('Unsupported feed type');
  });
});
