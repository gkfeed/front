// @vitest-environment jsdom

import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { preloadProviderCards, renderFeedItem } from './FeedItemCard.component.testUtils';

preloadProviderCards('kick');

describe('FeedItemCard Kick player', () => {
  it('shows the stream thumbnail, title and channel, then plays the stream', async () => {
    renderFeedItem({
      title: 'some_channel: Tournament final',
      link: 'https://kick.com/some_channel',
      text: '<img src="https://web.kick.com/api/v1/channels/1/thumbnail.jpeg?height=720"><br>Tournament final',
    });

    expect(await screen.findByRole('heading', { name: 'Tournament final' })).toBeTruthy();
    expect(screen.getByText('some_channel').className).toContain('reader-card__channel');
    expect(document.querySelector('img')?.src).toContain('/channels/1/thumbnail.jpeg');

    fireEvent.click(screen.getByRole('button', { name: 'Play some_channel on Kick' }));
    expect(screen.getByTitle('some_channel Kick player').getAttribute('src'))
      .toBe('https://player.kick.com/some_channel?autoplay=true');
  });

  it('leaves links to recorded videos as ordinary items', () => {
    renderFeedItem({ link: 'https://kick.com/some_channel/videos/1' });

    expect(screen.queryByRole('button', { name: /on Kick/ })).toBeNull();
  });
});
