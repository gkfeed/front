import { describe, expect, it } from 'vitest';

import { feedSourceLabel } from './feedSourceLabel';

describe('feedSourceLabel', () => {
  it.each([
    ['https://example.com/news/feed.xml', 'example.com/news/feed.xml'],
    ['http://www.example.org/path?topic=news#latest', 'example.org/path?topic=news#latest'],
    ['https://www.tiktok.com/@creator', '@creator'],
    ['https://instagram.com/creator/', '@creator'],
    ['https://www.instagram.com/city.frames/?igsh=abc', '@city.frames'],
    ['https://youtube.com/@creator/shorts', '@creator/shorts'],
    ['https://www.youtube.com/channel/UC123/videos/', 'channel/UC123/videos'],
    ['https://t.me/channel', '@channel'],
    ['https://t.me/s/tech_digest/', '@tech_digest'],
    ['https://reddit.com/r/gaming', 'r/gaming'],
    ['https://www.reddit.com/user/player/submitted/', 'user/player/submitted'],
  ])('labels %s as %s', (url, label) => {
    expect(feedSourceLabel(url)).toBe(label);
  });

  it.each([
    'instagram.com/explore/', 'instagram.com/p/ABC/', 'instagram.com.evil.example/name',
    'tiktok.com/@creator/video/123', 'youtube.com/watch?v=abc', 'youtube.com/shorts/abc',
    't.me/+invite', 't.me/share/url?url=abc', 't.me/proxy?server=abc', 't.me/channel/42',
    'reddit.com/r/gaming/comments/123/post', 'example.org/@name',
  ])('keeps the domain for %s', (address) => {
    expect(feedSourceLabel(`https://www.${address}`)).toBe(address);
  });

  it('handles a non-URL source', () => {
    expect(feedSourceLabel('legacy feed')).toBe('legacy feed');
  });
});
