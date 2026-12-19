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
    'https://rutube.ru/channel/639184/',
    'https://rutube.ru/channel/639184/videos/?tab=all',
    'https://rutube.ru/video/person/313878/?view=all',
    'https://rutube.ru/u/Example_name-2/',
    'http://www.rutube.ru/u/Example_name-2/videos?ref=share',
  ])('accepts RuTube channel URL %s and preserves it in the request', (url) => {
    const feed = { ...EMPTY_FEED, type: 'rutube', url };
    expect(isFeedFieldValid(feed, 'url')).toBe(true);
    expect(toFeedCreationInput(feed)).toEqual({ type: 'rutube', url });
    expect(toFeedCreationInput({ ...feed, type: '' })).toEqual({ url });
  });

  it.each([
    'https://rutube.ru/video/0123456789abcdef0123456789abcdef/',
    'https://rutube.ru/channel/639184/playlists/',
    'https://rutube.ru/channel/not-a-number/',
    'https://rutube.ru/u/channel.name/',
    'https://rutube.ru.example.com/channel/639184/',
    'https://user@rutube.ru/channel/639184/',
    'https://rutube.ru:8080/channel/639184/',
    'ftp://rutube.ru/channel/639184/',
  ])('rejects unsupported RuTube channel URL %s', (url) => {
    const feed = { ...EMPTY_FEED, type: 'rutube', url };
    expect(isFeedFieldValid(feed, 'url')).toBe(false);
    expect(() => toFeedCreationInput(feed)).toThrow('Invalid RuTube channel URL');
  });

  it.each(['author.today', 'telegram', 'epic:freegames', 'liveball', 'soundcloud', 'steam:wishlist'])('excludes %s from creation and retains its saved-feed metadata', (type) => {
    expect(FEED_CREATION_TYPE_OPTIONS.map(({ value }) => value)).not.toContain(type);
    expect(FEED_TYPE_OPTIONS.some(({ value }) => value === type)).toBe(true);
    expect(isFeedFieldValid({ ...EMPTY_FEED, type }, 'type')).toBe(false);
    expect(() => toFeedCreationInput({ ...EMPTY_FEED, type })).toThrow('Unsupported feed type');
  });
});
