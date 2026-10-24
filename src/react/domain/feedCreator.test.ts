import { describe, expect, it } from 'vitest';

import { EMPTY_FEED, FEED_CREATION_TYPE_OPTIONS, getEpicFreeGamesFeed, getSteamWishlistFeed, isFeedFieldValid, toFeedCreationInput } from './feedCreator';
import { EPIC_FREE_GAMES_FEED, FEED_TYPE_OPTIONS } from '../../../shared/feedTypes';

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

  it.each(['author.today', 'telegram'])('excludes %s from creation and retains its saved-feed metadata', (type) => {
    expect(FEED_CREATION_TYPE_OPTIONS.map(({ value }) => value)).not.toContain(type);
    expect(FEED_TYPE_OPTIONS.some(({ value }) => value === type)).toBe(true);
    expect(isFeedFieldValid({ ...EMPTY_FEED, type }, 'type')).toBe(false);
    expect(() => toFeedCreationInput({ ...EMPTY_FEED, type })).toThrow('Unsupported feed type');
  });
  it('recognizes the Epic free games preset and normalizes its trailing slash', () => {
    expect(getEpicFreeGamesFeed(EPIC_FREE_GAMES_FEED.url + '/')).toEqual(EPIC_FREE_GAMES_FEED);
    expect(getEpicFreeGamesFeed('https://store.epicgames.com/fr/free-games')).toBeNull();
  });

  it('recognizes Steam share links and allows supported profile URLs when Steam is selected', () => {
    const url = 'https://store.steampowered.com/wishlist/profiles/76561198000000000/';
    expect(getSteamWishlistFeed(url)).toMatchObject({ type: 'steam:wishlist', url });
    expect(isFeedFieldValid({ ...EMPTY_FEED, type: 'steam:wishlist',
      url: 'https://steamcommunity.com/profiles/76561198000000000' }, 'url')).toBe(true);
    expect(isFeedFieldValid({ ...EMPTY_FEED, type: 'steam:wishlist', url: 'https://example.com' }, 'url')).toBe(false);
  });

});
