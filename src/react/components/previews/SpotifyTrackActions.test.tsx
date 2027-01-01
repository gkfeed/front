// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { useSpotifyTrack } from '../../hooks/useSpotifyTrack';
import { SpotifyTrackActions } from './SpotifyTrackActions';

vi.mock('../../hooks/useSpotifyTrack');

const track = {
  enabled: true,
  liked: false,
  playlists: undefined,
  status: 'idle' as const,
  toggleLike: vi.fn(),
  loadPlaylists: vi.fn(),
  addToPlaylist: vi.fn(),
};

afterEach(() => { cleanup(); vi.resetAllMocks(); });

it('fills the heart of a liked track and keeps the button names free of symbols', () => {
  vi.mocked(useSpotifyTrack).mockReturnValue(track);
  const { rerender } = render(<SpotifyTrackActions trackId="1" />);
  const like = screen.getByRole('button', { name: 'Like track' });
  expect(like.getAttribute('aria-pressed')).toBe('false');
  expect(like.querySelector('svg')?.getAttribute('fill')).toBe('none');
  fireEvent.click(like);
  expect(track.toggleLike).toHaveBeenCalledOnce();

  const add = screen.getByRole('button', { name: 'Add to playlist' });
  expect(add.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  fireEvent.click(add);
  expect(track.loadPlaylists).toHaveBeenCalledOnce();

  vi.mocked(useSpotifyTrack).mockReturnValue({ ...track, liked: true });
  rerender(<SpotifyTrackActions trackId="1" />);
  expect(like.getAttribute('aria-pressed')).toBe('true');
  expect(like.querySelector('svg')?.getAttribute('fill')).toBe('currentColor');
});

it('disables both actions while Spotify is busy', () => {
  vi.mocked(useSpotifyTrack).mockReturnValue({ ...track, status: 'busy' });
  render(<SpotifyTrackActions trackId="1" />);
  for (const button of screen.getAllByRole<HTMLButtonElement>('button')) expect(button.disabled).toBe(true);
});

it('styles every control as a shared button and the result as plain text', () => {
  const shared = 'ui-button--secondary';
  vi.mocked(useSpotifyTrack).mockReturnValue({ ...track, playlists: [{ id: 'p', name: 'Road' }], status: 'failed' });
  const { rerender } = render(<SpotifyTrackActions trackId="1" />);
  for (const control of [screen.getByRole('button'), screen.getByRole('combobox'), screen.getByRole('link')]) {
    expect(control.classList.contains(shared)).toBe(true);
  }
  expect(screen.getByRole('alert').classList.contains(shared)).toBe(false);

  vi.mocked(useSpotifyTrack).mockReturnValue({ ...track, status: 'added' });
  rerender(<SpotifyTrackActions trackId="1" />);
  expect(screen.getByRole('status').classList.contains(shared)).toBe(false);
});
