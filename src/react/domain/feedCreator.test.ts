import { describe, expect, it } from 'vitest';

import {
  EMPTY_FEED,
  getFeedCreatorFields,
  inferFeedTitleFromUrl,
  inferInstagramFeedTitleFromUrl,
  inferFeedSourceFromLazyUrl,
  isFeedFieldValid,
  normalizeInstagramFeedUrl,
  normalizeLazyFeedUrl,
  trimFeed,
} from './feedCreator';

describe('feed creator domain', () => {
  it('configures URL-only and manual fields independently', () => {
    expect(getFeedCreatorFields('lazy').map((field) => field.id)).toEqual(['url']);
    expect(getFeedCreatorFields('extended').map((field) => field.id)).toEqual(['url', 'title', 'type']);
  });

  it('validates required fields and only accepts HTTP(S) feed URLs', () => {
    expect(isFeedFieldValid(EMPTY_FEED, 'title')).toBe(false);
    expect(isFeedFieldValid({ ...EMPTY_FEED, title: 'News' }, 'title')).toBe(true);
    expect(isFeedFieldValid({ ...EMPTY_FEED, url: 'https://example.com/feed.xml' }, 'url')).toBe(true);
    expect(isFeedFieldValid({ ...EMPTY_FEED, url: 'ftp://example.com/feed.xml' }, 'url')).toBe(false);
    expect(isFeedFieldValid({ ...EMPTY_FEED, url: 'javascript:alert(1)' }, 'url')).toBe(false);
  });

  it('trims values before the manual create request', () => {
    expect(trimFeed({ title: '  News ', type: ' yt ', url: ' https://example.com ' })).toEqual({
      title: 'News',
      type: 'yt',
      url: 'https://example.com',
    });
  });

  it('removes share parameters from YouTube channel URLs before lazy creation', () => {
    expect(normalizeLazyFeedUrl(
      ' https://youtube.com/channel/UCSiRS-W-yfPOg3VK1tthlXQ?si=9ox1NKEtHJ6v3YRg ',
    )).toBe('https://www.youtube.com/channel/UCSiRS-W-yfPOg3VK1tthlXQ');
    expect(inferFeedSourceFromLazyUrl(
      'https://youtube.com/channel/UCSiRS-W-yfPOg3VK1tthlXQ?si=9ox1NKEtHJ6v3YRg',
    )).toEqual({
      type: 'yt',
      url: 'https://www.youtube.com/channel/UCSiRS-W-yfPOg3VK1tthlXQ',
    });
  });

  it('leaves non-channel lazy feed URLs unchanged', () => {
    expect(normalizeLazyFeedUrl(' https://example.com/feed.xml?token=value '))
      .toBe('https://example.com/feed.xml?token=value');
    expect(normalizeLazyFeedUrl('https://youtube.com/watch?v=video&si=share'))
      .toBe('https://youtube.com/watch?v=video&si=share');
    expect(inferFeedSourceFromLazyUrl('https://youtube.com/watch?v=video&si=share')).toBeNull();
  });

  it.each([
    'https://liveball.sx',
    ' http://www.liveball.sx/?ref=share#top ',
  ])('recognizes the Liveball homepage for URL-only creation: %s', (url) => {
    expect(inferFeedSourceFromLazyUrl(url)).toEqual({ type: 'liveball', url: 'https://liveball.sx/' });
  });

  it.each([
    'https://liveball.sx.example.org/',
    'https://other.liveball.sx/',
    'https://liveball.sx/match/123',
    'https://user:pass@liveball.sx/',
    'https://liveball.sx:8443/',
    'ftp://liveball.sx/',
    'not a url',
  ])('does not infer Liveball from %s', (url) => {
    expect(inferFeedSourceFromLazyUrl(url)).toBeNull();
  });

  it.each([
    ['https://boosty.to/2hidden', '2hidden'],
    ['http://www.BOOSTY.to/A-b_c.d/?ref=share#top', 'A-b_c.d'],
  ])('recognizes Boosty author URLs: %s', (url, author) => {
    expect(inferFeedSourceFromLazyUrl(url)).toEqual({ type: 'boosty', url });
    expect(isFeedFieldValid({ ...EMPTY_FEED, type: 'boosty', url }, 'url')).toBe(true);
    expect(inferFeedTitleFromUrl(url)).toBe(author);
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
  ])('does not accept %s as a Boosty author URL', (url) => {
    expect(inferFeedSourceFromLazyUrl(url)).toBeNull();
    expect(isFeedFieldValid({ ...EMPTY_FEED, type: 'boosty', url }, 'url')).toBe(false);
  });

  it.each([
    'https://soundcloud.com/vgetnyl',
    'https://www.soundcloud.com/vgetnyl/tracks/?ref=share',
  ])('recognizes SoundCloud profile URLs: %s', (url) => {
    expect(inferFeedSourceFromLazyUrl(url)).toEqual({ type: 'soundcloud', url });
    expect(isFeedFieldValid({ ...EMPTY_FEED, type: 'soundcloud', url }, 'url')).toBe(true);
    expect(inferFeedTitleFromUrl(url)).toBe('vgetnyl');
  });

  it.each([
    'https://soundcloud.com/',
    'https://soundcloud.com/vgetnyl/ivycraft-tajp-trek',
    'https://soundcloud.com/vgetnyl/sets/playlist',
    'https://soundcloud.com.example.org/vgetnyl',
    'https://user:pass@soundcloud.com/vgetnyl',
  ])('does not accept %s as a SoundCloud profile', (url) => {
    expect(inferFeedSourceFromLazyUrl(url)).toBeNull();
    expect(isFeedFieldValid({ ...EMPTY_FEED, type: 'soundcloud', url }, 'url')).toBe(false);
  });

  it('uses the Instagram profile username as its title', () => {
    const url = 'https://www.instagram.com/katya.marfaknchov?stkn=ZmJ1bHY0bWZ6eXh2';

    expect(inferInstagramFeedTitleFromUrl(url)).toBe('katya.marfaknchov');
    expect(inferFeedTitleFromUrl(url)).toBe('katya.marfaknchov');
    expect(normalizeInstagramFeedUrl(url))
      .toBe('https://www.instagram.com/katya.marfaknchov');
  });

  it('does not treat Instagram content and reserved paths as profile usernames', () => {
    expect(inferInstagramFeedTitleFromUrl('https://www.instagram.com/reel/ABC123/')).toBeNull();
    expect(inferInstagramFeedTitleFromUrl('https://www.instagram.com/explore/')).toBeNull();
  });
});
