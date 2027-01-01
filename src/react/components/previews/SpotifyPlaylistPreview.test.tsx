// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  loadSpotifyIframeApi,
  type SpotifyEmbedController,
  type SpotifyIframeApi,
} from '../../services/spotifyIframeApi';
import { SpotifyPlaylistPreview } from './SpotifyPlaylistPreview';

vi.mock('../../services/spotifyIframeApi', () => ({
  loadSpotifyIframeApi: vi.fn(),
}));

const mockedLoadSpotifyIframeApi = vi.mocked(loadSpotifyIframeApi);
const props = {
  embedUrl: 'https://open.spotify.com/embed/track/11dFghVXANMlKmJXsNCbNl',
  embedHeight: 152 as const,
  spotifyUrl: 'https://open.spotify.com/track/11dFghVXANMlKmJXsNCbNl',
  imageSrc: 'https://example.com/cover.jpg',
  imageAlt: 'Cover',
  title: 'Example track',
  onPreviewError: vi.fn(),
  releaseDate: {
    dateTime: '2025-02-14',
    text: 'February 14, 2025',
    ariaLabel: 'Released: February 14, 2025',
  },
};
const album = {
  embedUrl: 'https://open.spotify.com/embed/album/5n9oHQlYB2XRQZqFrJILxx',
  embedHeight: 352 as const,
  spotifyUrl: 'https://open.spotify.com/album/5n9oHQlYB2XRQZqFrJILxx',
};

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe('SpotifyPlaylistPreview', () => {
  it('shows the release date over the cover', () => {
    render(<SpotifyPlaylistPreview {...props} />);

    const releaseDate = screen.getByText('February 14, 2025');
    expect(releaseDate.closest('button')).toBeTruthy();
    expect(releaseDate.getAttribute('datetime')).toBe('2025-02-14');
  });

  it('starts playback through the Spotify IFrame API on desktop', async () => {
    const play = vi.fn();
    const destroy = vi.fn();
    const createController = vi.fn<SpotifyIframeApi['createController']>((_element, _options, callback) => {
      callback({ play, destroy, addListener: vi.fn() });
    });
    mockedLoadSpotifyIframeApi.mockResolvedValue({ createController });

    render(<SpotifyPlaylistPreview {...props} />);
    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => expect(play).toHaveBeenCalledOnce());
    expect(createController).toHaveBeenCalledWith(
      expect.any(HTMLElement),
      {
        url: props.spotifyUrl,
        width: '100%',
        height: props.embedHeight,
      },
      expect.any(Function),
    );
    expect(screen.getByTitle('Spotify player: Example track').hasAttribute('hidden')).toBe(true);
  });

  it('follows the playing track and keeps it when Spotify reports only the album', async () => {
    let update: Parameters<SpotifyEmbedController['addListener']>[1] | undefined;
    mockedLoadSpotifyIframeApi.mockResolvedValue({
      createController: (_element, _options, callback) => callback({
        play: vi.fn(),
        destroy: vi.fn(),
        addListener: (_event, listener) => { update = listener; },
      }),
    });
    const [first, second] = ['4Wg5L3M5gdP9E3yJr9tZZG', '11dFghVXANMlKmJXsNCbNl'];
    render(<SpotifyPlaylistPreview {...props} {...album} trackIds={[first!, second!]} />);
    fireEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(update).toBeDefined());
    expect(screen.queryByRole('link')).toBeNull();

    fireEvent.change(screen.getByRole('combobox'), { target: { value: first } });
    expect(screen.getByRole('link').getAttribute('href')).toBe(`https://open.spotify.com/track/${first}`);
    act(() => update!({ data: { playingURI: 'spotify:album:5n9oHQlYB2XRQZqFrJILxx' } }));
    expect(screen.getByRole('link').getAttribute('href')).toBe(`https://open.spotify.com/track/${first}`);
    act(() => update!({ data: { playingURI: `spotify:track:${second}` } }));
    expect(screen.getByRole('link').getAttribute('href')).toBe(`https://open.spotify.com/track/${second}`);
  });

  it('opens a single as its track', () => {
    mockedLoadSpotifyIframeApi.mockRejectedValue(new Error('blocked'));
    render(<SpotifyPlaylistPreview {...props} {...album} trackIds={['11dFghVXANMlKmJXsNCbNl']} />);
    fireEvent.click(screen.getByRole('button'));
    expect(screen.getByTitle('Spotify player: Example track').getAttribute('src')).toBe(props.embedUrl);
    const link = screen.getByRole('link', { name: 'Open in Spotify' });
    expect(link.getAttribute('href')).toBe(props.spotifyUrl);
    expect(link.querySelector('svg')).toBeTruthy();
  });

  it('keeps the ordinary player on Apple mobile devices', () => {
    vi.stubGlobal('navigator', {
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
      platform: 'iPhone',
      maxTouchPoints: 5,
    });

    render(<SpotifyPlaylistPreview {...props} />);
    fireEvent.click(screen.getByRole('button'));

    expect(mockedLoadSpotifyIframeApi).not.toHaveBeenCalled();
    expect(screen.getByTitle('Spotify player: Example track').hasAttribute('hidden')).toBe(false);
  });
});
