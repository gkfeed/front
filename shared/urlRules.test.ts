import { describe, expect, it } from 'vitest';

import {
  getMatreshkaVideoIdFromUrl,
  getSasflixPublicationIdFromUrl,
  getYoutubeVideoIdFromUrl,
  isHltvMatchUrl,
  isInstagramMediaUrl,
  isLiquipediaMatchUrl,
  isOneFootballMatchUrl,
  isRedditVideoUrl,
  isTikTokVideoUrl,
  isVkHost,
  isYoutubeVideoUrl,
  normalizeShikimoriAnimeUrl,
  normalizeVkWallPostUrl,
} from './urlRules.js';

const url = (value: string) => new URL(value);

describe('shared URL rules', () => {
  it.each([
    '/animes/59135-class-no-daikirai?episode=6#news',
    'https://shikimori.one/animes/59135-class-no-daikirai?episode=6#news',
    'http://www.shikimori.one/animes/59135-class-no-daikirai?episode=6#news',
    'https://shikimori.io/animes/59135-class-no-daikirai?episode=6#news',
  ])('uses the current Shikimori host for anime URL %s', (value) => {
    expect(normalizeShikimoriAnimeUrl(value))
      .toBe('https://shikimori.io/animes/59135-class-no-daikirai?episode=6#news');
  });

  it.each([
    '/animes/z235-meitantei-conan',
    '/animes/59135',
    '/animes/59135?episode=6',
    '/animes/59135#news',
  ])('resolves a relative Shikimori anime URL %s', (value) => {
    expect(normalizeShikimoriAnimeUrl(value)).toBe(`https://shikimori.io${value}`);
  });

  it.each([
    'not a URL',
    '/animes/not-an-id',
    '//example.com/animes/59135',
    'https://example.com/animes/59135',
    'https://shikimori.one.example.com/animes/59135',
    'https://shikimori.one/mangas/59135',
    'ftp://shikimori.one/animes/59135',
    'https://user:password@shikimori.one/animes/59135',
    'https://shikimori.one:8080/animes/59135',
  ])('leaves unrelated or unsupported Shikimori URL %s unchanged', (value) => {
    expect(normalizeShikimoriAnimeUrl(value)).toBe(value);
  });

  it.each([
    ['https://youtu.be/abc123xyz', 'abc123xyz'],
    ['https://www.youtube.com/watch?v=abc123xyz', 'abc123xyz'],
    ['https://m.youtube.com/shorts/abc123xyz', 'abc123xyz'],
  ])('recognizes YouTube video URL %s', (value, videoId) => {
    expect(getYoutubeVideoIdFromUrl(url(value))).toBe(videoId);
    expect(isYoutubeVideoUrl(url(value))).toBe(true);
  });

  it.each([
    'https://youtube.com.example.org/watch?v=abc123xyz',
    'ftp://youtube.com/watch?v=abc123xyz',
    'https://www.youtube.com/@creator',
  ])('rejects non-video YouTube URL %s', (value) => {
    expect(isYoutubeVideoUrl(url(value))).toBe(false);
  });

  it.each([
    'https://www.tiktok.com/@creator/video/123',
    'https://m.tiktok.com/v/123',
    'http://tiktok.com/v/123/',
  ])('recognizes TikTok video URL %s', (value) => {
    expect(isTikTokVideoUrl(url(value))).toBe(true);
  });

  it.each([
    'https://tiktok.com.example.org/video/123',
    'https://tiktok.com/video/123abc',
    'ftp://tiktok.com/video/123',
    'https://tiktok.com/@creator/post/123',
  ])('rejects non-video TikTok URL %s', (value) => {
    expect(isTikTokVideoUrl(url(value))).toBe(false);
  });

  it.each([
    'https://v.redd.it/abc123',
    'https://v.redd.it/abc123/DASH_720.mp4?source=fallback',
    'https://v.redd.it/abc123/HLSPlaylist.m3u8?a=token&v=1',
  ])('recognizes Reddit video URL %s', (value) => {
    expect(isRedditVideoUrl(url(value))).toBe(true);
  });

  it.each([
    'https://v.redd.it.example.org/abc123',
    'https://v.redd.it/abc123/DASHPlaylist.mpd',
    'https://v.redd.it/abc123/other.m3u8',
    'ftp://v.redd.it/abc123',
    'https://i.redd.it/abc123.jpg',
  ])('rejects non-video Reddit URL %s', (value) => {
    expect(isRedditVideoUrl(url(value))).toBe(false);
  });

  it.each([
    ['https://www.hltv.org/matches/2396006/match', true],
    ['https://www.hltv.org/team/7020/spirit', false],
    ['https://hltv.org.example.org/matches/2396006/match', false],
    ['https://m.hltv.org/matches/2396006/match', false],
  ])('keeps HLTV match URL boundaries for %s', (value, expected) => {
    expect(isHltvMatchUrl(url(value))).toBe(expected);
  });

  it.each([
    ['https://onefootball.com/en/match/2700208', true],
    ['https://www.onefootball.com/de/spiel/2700208', true],
    ['https://onefootball.com/en/team/barcelona-5', false],
    ['https://onefootball.com.example.org/en/match/2700208', false],
  ])('keeps OneFootball match URL boundaries for %s', (value, expected) => {
    expect(isOneFootballMatchUrl(url(value))).toBe(expected);
  });

  it.each([
    ['https://liquipedia.net/dota2/Match%3AID_example', true],
    ['https://liquipedia.net/dota2/Match:ID_example', true],
    ['https://liquipedia.net/dota2/The_International/2026', false],
    ['https://liquipedia.net.example.org/dota2/Match:ID_example', false],
  ])('keeps Liquipedia match URL boundaries for %s', (value, expected) => {
    expect(isLiquipediaMatchUrl(url(value))).toBe(expected);
  });

  it.each([
    ['vk.com', true],
    ['m.vk.com', true],
    ['vkvideo.ru', true],
    ['vk.com.example.org', false],
  ])('keeps VK host boundaries for %s', (hostname, expected) => {
    expect(isVkHost(hostname)).toBe(expected);
  });

  it('uses vk.com for VK wall posts and preserves their query and fragment', () => {
    expect(normalizeVkWallPostUrl('https://vk.ru/wall-50883936_828158?foo=bar#reply'))
      .toBe('https://vk.com/wall-50883936_828158?foo=bar#reply');
    expect(normalizeVkWallPostUrl('http://m.vk.ru/wall-1_2/'))
      .toBe('https://vk.com/wall-1_2/');
  });

  it.each([
    'https://vk.ru/video_ext.php?oid=-1&id=2',
    'https://vk.ru/profile',
    'https://vk.ru.example.org/wall-1_2',
    'https://user@vk.ru/wall-1_2',
    'invalid URL',
  ])('leaves non-wall or untrusted VK URLs unchanged: %s', (value) => {
    expect(normalizeVkWallPostUrl(value)).toBe(value);
  });

  it.each([
    ['https://www.instagram.com/reel/Video_123/', true],
    ['http://instagram.com/p/Post-123', true],
    ['https://user@instagram.com/p/Post123', false],
    ['https://instagram.com.example.org/p/Post123', false],
    ['https://instagram.com/profile/Post123', false],
  ])('keeps Instagram media URL boundaries for %s', (value, expected) => {
    expect(isInstagramMediaUrl(url(value))).toBe(expected);
  });

  it.each([
    ['https://matreshka.tv/video/episode_123', 'episode_123'],
    ['https://www.matreshka.tv/embed/video/episode-123/', 'episode-123'],
    ['http://matreshka.tv/video/episode', null],
    ['https://matreshka.tv.example.org/video/episode', null],
    ['https://user@matreshka.tv/video/episode', null],
  ])('extracts a bounded Matreshka video id from %s', (value, expected) => {
    expect(getMatreshkaVideoIdFromUrl(url(value))).toBe(expected);
  });

  it('extracts a Sasflix publication id through the shared rule', () => {
    expect(getSasflixPublicationIdFromUrl(url(
      'https://sasflix.ru/documentary/630ffde7-febb-4f95-a490-6208d8770dea',
    ))).toBe('630ffde7-febb-4f95-a490-6208d8770dea');
    expect(getSasflixPublicationIdFromUrl(url(
      'http://sasflix.ru/documentary/630ffde7-febb-4f95-a490-6208d8770dea',
    ))).toBeNull();
  });
});
