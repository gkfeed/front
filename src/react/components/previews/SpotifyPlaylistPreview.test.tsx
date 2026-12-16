// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  loadSpotifyIframeApi,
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

  it('targets the playing song and clears the previous song when playback changes', async () => {
    const listeners = new Map<string, (event: { data: { playingURI: string } }) => void>();
    mockedLoadSpotifyIframeApi.mockResolvedValue({
      createController: (_, __, callback) => callback({
        play: vi.fn(),
        destroy: vi.fn(),
        addListener: (event, listener) => listeners.set(event, listener),
      }),
    });
    render(<SpotifyPlaylistPreview
      {...props}
      embedUrl="https://open.spotify.com/embed/album/5n9oHQlYB2XRQZqFrJILxx"
      spotifyUrl="https://open.spotify.com/album/5n9oHQlYB2XRQZqFrJILxx"
      embedHeight={352}
    />);
    fireEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(listeners.has('playback_started')).toBe(true));
    expect(screen.queryByRole('link')).toBeNull();

    function play(event: string, playingURI: string) {
      act(() => listeners.get(event)!({ data: { playingURI } }));
    }
    play('playback_started', 'spotify:track:11dFghVXANMlKmJXsNCbNl');
    expect(screen.getByRole('link').getAttribute('href')).toBe(props.spotifyUrl);
    play('playback_update', 'spotify:track:7a3LWj5xSFhFRYmztS8wgK');
    expect(screen.getByRole('link').getAttribute('href')).toBe('https://open.spotify.com/track/7a3LWj5xSFhFRYmztS8wgK');
    play('playback_started', 'spotify:album:5n9oHQlYB2XRQZqFrJILxx');
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('opens a single as a track with actions even when the controller is unavailable', async () => {
    mockedLoadSpotifyIframeApi.mockRejectedValue(new Error('blocked'));
    render(<SpotifyPlaylistPreview
      {...props}
      embedUrl="https://open.spotify.com/embed/album/5n9oHQlYB2XRQZqFrJILxx"
      spotifyUrl="https://open.spotify.com/album/5n9oHQlYB2XRQZqFrJILxx"
      embedHeight={352}
      trackIds={['11dFghVXANMlKmJXsNCbNl']}
    />);
    fireEvent.click(screen.getByRole('button'));
    expect(screen.getByTitle('Spotify player: Example track').getAttribute('src')).toBe(props.embedUrl);
    expect(screen.getByRole('link').getAttribute('href')).toBe(props.spotifyUrl);
    fireEvent.click(screen.getByRole('button', { name: /Like track/ }));
    expect(await screen.findByText(/Liked Songs/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Add to playlist/ }));
    expect(await screen.findByText(/Open the track in Spotify and choose/)).toBeTruthy();
  });

  it('lets the listener choose a track if Spotify reports only the album', () => {
    mockedLoadSpotifyIframeApi.mockRejectedValue(new Error('blocked'));
    render(<SpotifyPlaylistPreview
      {...props}
      embedUrl="https://open.spotify.com/embed/album/5n9oHQlYB2XRQZqFrJILxx"
      spotifyUrl="https://open.spotify.com/album/5n9oHQlYB2XRQZqFrJILxx"
      embedHeight={352}
      trackIds={['4Wg5L3M5gdP9E3yJr9tZZG', '11dFghVXANMlKmJXsNCbNl']}
    />);
    fireEvent.click(screen.getByRole('button'));
    expect(screen.queryByRole('link')).toBeNull();
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '11dFghVXANMlKmJXsNCbNl' } });
    expect(screen.getByRole('link').getAttribute('href')).toBe(props.spotifyUrl);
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
