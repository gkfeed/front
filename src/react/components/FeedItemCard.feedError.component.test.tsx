// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { catalogCandidates } from '../features/live/liveCatalog';
import { getArticlePreview, getLiquipediaPreview, getPreview, item, renderFeedItem } from './FeedItemCard.component.testUtils';
import { liveProviderRegistry } from './live/liveProviderRegistry';
import { FeedItemCard } from './FeedItemCard';
import { ShareItemButton } from './ShareItemButton';

const FEED_URLS = [
  'https://example.com/rss',
  'https://example.com/cover.jpg',
  'https://trashbox.ru/feed',
  'https://www.youtube.com/@name',
  'https://www.youtube.com/watch?v=abc123xyz',
  'https://www.twitch.tv/name',
  'https://www.tiktok.com/@name/video/123',
  'https://www.instagram.com/reel/Video123/',
  'https://vk.com/name',
  'https://www.reddit.com/r/example',
  'https://hdrezka.me/films/drama/123-story.html',
  'https://open.spotify.com/album/5n9oHQlYB2XRQZqFrJILxx',
  'https://liquipedia.net/dota2/Match:ID_abc_R01-M001',
  'https://liveball.sx/match/1635710',
  'https://onefootball.com/en/match/2700208',
  'https://t.me/name/123',
];

it.each(FEED_URLS)('shows only the feed error for %s', (url) => {
  const fetchSpy = vi.fn();
  vi.stubGlobal('fetch', fetchSpy);
  const link = `${url}#feed-error`;
  const { container } = renderFeedItem({
    link, title: '⚠️ Example is not updating', text: 'The source is limiting requests.',
  });

  expect(screen.getByRole('heading', { name: '⚠️ Example is not updating' })).toBeTruthy();
  expect(screen.getByText('The source is limiting requests.')).toBeTruthy();
  expect(screen.getAllByRole('link').map((element) => element.getAttribute('href'))).toEqual([link]);
  expect(container.querySelector('.reader-card')?.className).toBe('reader-card reader-card--feed-error');
  expect(container.querySelector('img, video, iframe, button')).toBeNull();
  for (const request of [getPreview, getLiquipediaPreview, getArticlePreview, fetchSpy]) {
    expect(request).not.toHaveBeenCalled();
  }
});

it('does not offer to send a feed error or check it for live streams', () => {
  const link = 'https://www.twitch.tv/name';
  const error = { ...item, link: `${link}#feed-error` };
  render(<ShareItemButton item={error} />);
  expect(screen.queryByRole('button')).toBeNull();
  cleanup();
  render(<ShareItemButton item={{ ...item, link }} />);
  expect(screen.getByRole('button')).toBeTruthy();

  expect(catalogCandidates([{ ...item, link }], liveProviderRegistry)).toHaveLength(1);
  expect(catalogCandidates([error], liveProviderRegistry)).toEqual([]);
});

it.each([
  ['inst', 'instagram.com · Instagram'],
  ['stories', 'instagram.com · Instagram stories'],
  ['new:type', 'instagram.com · new:type'],
])('names the failing %s feed', (type, label) => {
  const link = 'https://www.instagram.com/name#feed-error';
  render(<FeedItemCard item={{ ...item, link }} sourceType={type} />);
  expect(screen.getByText(label)).toBeTruthy();
});

it('shows when the failure happened', () => {
  const failedAt = '2026-12-28T11:20:00Z';
  const { container } = renderFeedItem({ link: 'https://example.com/rss#feed-error', failedAt });
  const time = container.querySelector('time');
  expect(time?.dateTime).toBe(failedAt);
  expect(time?.textContent).toMatch(/^Failed: Dec 28, 2026, /);
});

it('does not name the feed type on ordinary items', () => {
  render(<FeedItemCard item={item} sourceType="web" />);
  expect(screen.queryByText(/· Web/)).toBeNull();
});
