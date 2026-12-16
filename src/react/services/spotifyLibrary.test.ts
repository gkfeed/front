import { afterEach, expect, it, vi } from 'vitest';
import { SpotifyLibrary } from './spotifyLibrary';

afterEach(() => vi.unstubAllGlobals());

const uri = 'spotify:track:11dFghVXANMlKmJXsNCbNl';

it('reads, likes and unlikes a track by URI', async () => {
  const request = vi.fn().mockResolvedValueOnce(Response.json([false])).mockResolvedValue(new Response());
  vi.stubGlobal('fetch', request);
  const library = new SpotifyLibrary('token', Date.now() + 60_000);
  expect(await library.liked(uri)).toBe(false);
  await library.setLiked(uri, true);
  await library.setLiked(uri, false);
  const url = 'https://api.spotify.com/v1/me/library';
  const query = '?uris=' + encodeURIComponent(uri);
  expect(request.mock.calls.map(([path, options]) => [path, options.method])).toEqual([
    [url + '/contains' + query, 'GET'],
    [url + query, 'PUT'],
    [url + query, 'DELETE'],
  ]);
});

it('lists owned playlists across pages and appends just the selected track', async () => {
  const owned = { id: 'mine', name: 'Rock', owner: { id: 'user' } };
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json({ id: 'user' }))
    .mockResolvedValueOnce(Response.json({ items: [{ owner: { id: 'another' } }], next: 'page2' }))
    .mockResolvedValueOnce(Response.json({ items: [owned], next: null }))
    .mockResolvedValueOnce(new Response());
  vi.stubGlobal('fetch', request);
  const library = new SpotifyLibrary('token', Date.now() + 60_000);
  expect(await library.playlists()).toEqual([owned]);
  await library.add(uri, owned.id);
  expect(request).toHaveBeenLastCalledWith('https://api.spotify.com/v1/playlists/mine/items', expect.objectContaining({
    method: 'POST', body: JSON.stringify({ uris: [uri] }),
  }));
});

it('invalidates an expired login without reporting success', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 401 })));
  const library = new SpotifyLibrary('token', Date.now() + 60_000);
  await expect(library.setLiked(uri, true)).rejects.toThrow('401');
  expect(library.expired).toBe(true);
});
