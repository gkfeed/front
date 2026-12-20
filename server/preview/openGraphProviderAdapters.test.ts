import { describe, expect, it } from 'vitest';

import { findOpenGraphProviderAdapter, openGraphProviderAdapters } from './openGraphProviderAdapters.js';

describe('Open Graph provider adapters', () => {
  it('keeps provider behaviors behind one adapter seam', () => {
    expect(openGraphProviderAdapters).toHaveLength(12);

    for (const value of [
      'https://store.epicgames.com/en-US/p/strange-antiquities-e37660',
      'https://www.hltv.org/matches/123/team-a-vs-team-b',
      'https://onefootball.com/en/match/2700208',
      'https://liveball.sx/match/1635710',
      'https://hdrezka.me/films/drama/123-story.html',
      'https://www.instagram.com/reel/ABC123/',
      'https://matreshka.tv/video/channel/',
      'https://sasflix.ru/topic/630ffde7-febb-4f95-a490-6208d8770dea',
      'https://shikimori.one/animes/63347-world-is-dancing',
      'https://shikimori.io/animes/z235-meitantei-conan',
      'https://vk.ru/wall-1_2',
      'https://www.youtube.com/watch?v=abc123xyz',
      'https://www.reddit.com/r/omarchy/comments/1wrjlkh/introducing_omaphoto_photo_editor/',
    ]) {
      expect(findOpenGraphProviderAdapter(new URL(value)), value).toBeDefined();
    }
  });

  it('leaves ordinary pages to the generic preview module', () => {
    expect(findOpenGraphProviderAdapter(new URL('https://example.com/posts/1'))).toBeUndefined();
  });
});
