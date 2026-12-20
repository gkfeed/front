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
    expect(() => toFeedCreationInput({ ...EMPTY_FEED, type: 'boosty', url })).toThrow('Invalid Boosty author URL');
    expect(isFeedFieldValid({ ...EMPTY_FEED, type: 'boosty', url }, 'url')).toBe(false);
    expect(toFeedCreationInput({ ...EMPTY_FEED, url })).toEqual({ url });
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
