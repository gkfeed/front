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

  it.each([
    ['https://boosty.to/2hidden', '2hidden'],
    ['http://www.BOOSTY.to/A-b_c.d/?ref=share#top', 'A-b_c.d'],
  ])('creates a Boosty author subscription from %s', (url, author) => {
    expect(isFeedFieldValid({ ...EMPTY_FEED, type: 'boosty', url }, 'url')).toBe(true);
    expect(toFeedCreationInput({ ...EMPTY_FEED, url })).toEqual({ url, type: 'boosty', title: author });
    expect(toFeedCreationInput({ url, type: 'boosty', title: ' My videos ' }))
      .toEqual({ url, type: 'boosty', title: 'My videos' });
    expect(toFeedCreationInput({ ...EMPTY_FEED, url, type: 'web' })).toEqual({ url, type: 'web' });
  });

  it.each([
    'https://boosty.to/',
    'https://boosty.to/2hidden/posts/447585f3-52b5-48ac-9f19-e3ed386375a3',
    'https://boosty.to/other/../2hidden',
    'https://boosty.to/2hidden//',
    'https://boosty.to/%32hidden',
    'https://boosty.to/.hidden',
    'https://boosty.to.example.org/2hidden',
    'https://api.boosty.to/2hidden',
    'https://user:pass@boosty.to/2hidden',
    'https://boosty.to:443/2hidden',
    'ftp://boosty.to/2hidden',
  ])('does not recognize %s as a Boosty author URL', (url) => {
    expect(isFeedFieldValid({ ...EMPTY_FEED, type: 'boosty', url }, 'url')).toBe(false);
    expect(toFeedCreationInput({ ...EMPTY_FEED, url })).toEqual({ url });
  });

  it.each(['author.today', 'telegram', 'epic:freegames', 'liveball', 'soundcloud', 'steam:wishlist'])('excludes %s from creation and retains its saved-feed metadata', (type) => {
    expect(FEED_CREATION_TYPE_OPTIONS.map(({ value }) => value)).not.toContain(type);
    expect(FEED_TYPE_OPTIONS.some(({ value }) => value === type)).toBe(true);
    expect(isFeedFieldValid({ ...EMPTY_FEED, type }, 'type')).toBe(false);
    expect(() => toFeedCreationInput({ ...EMPTY_FEED, type })).toThrow('Unsupported feed type');
  });
});
