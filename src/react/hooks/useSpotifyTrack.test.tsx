// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

import { connectSpotify, SpotifyLibrary } from '../services/spotifyLibrary';
import { AuthContext, type AuthContextValue } from '../state/authContext';
import { useSpotifyTrack } from './useSpotifyTrack';

vi.mock('../services/spotifyLibrary', { spy: true });

const auth = { user: { id: 1, name: 'user' } } as AuthContextValue;
const wrapper = ({ children }: { children: ReactNode }) => <AuthContext value={auth}>{children}</AuthContext>;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it('fails a like that Spotify never answers and lets the user try again', async () => {
  vi.useFakeTimers();
  vi.mocked(connectSpotify).mockResolvedValue(new SpotifyLibrary('token', Infinity));
  const request = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json([false]))
    .mockImplementationOnce((_, init) => new Promise((_, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    }))
    .mockResolvedValueOnce(new Response());
  vi.stubGlobal('fetch', request);
  const { result } = renderHook(() => useSpotifyTrack('1'), { wrapper });

  await act(async () => {
    void result.current.toggleLike();
    await vi.advanceTimersByTimeAsync(9_999);
  });
  expect(result.current.status).toBe('busy');
  await act(() => vi.advanceTimersByTimeAsync(1));
  expect(result.current).toMatchObject({ status: 'failed', liked: false });

  await act(() => result.current.toggleLike());
  expect(result.current).toMatchObject({ status: 'idle', liked: true });
  expect(request).toHaveBeenCalledTimes(3);
});
