import { afterEach, expect, it, vi } from 'vitest';
import { SpotifyLibrary } from './spotifyLibrary';

afterEach(() => vi.unstubAllGlobals());

const trackId = '11dFghVXANMlKmJXsNCbNl';
const api = 'https://api.spotify.com/v1';

function stubFetch(...responses: Response[]) {
  const request = vi.fn<typeof fetch>();
  responses.forEach((response) => request.mockResolvedValueOnce(response));
  vi.stubGlobal('fetch', request);
  return request;
}

it('reads, likes and unlikes the track', async () => {
  const request = stubFetch(Response.json([true]), new Response(), new Response());
  const library = new SpotifyLibrary('token', Infinity);
  expect(await library.isLiked(trackId)).toBe(true);
  await library.setLiked(trackId, true);
  await library.setLiked(trackId, false);
  expect(request.mock.calls.map(([url, init]) => [url, init?.method])).toEqual([
    [`${api}/me/library/contains?uris=spotify:track:${trackId}`, undefined],
    [`${api}/me/library?uris=spotify:track:${trackId}`, 'PUT'],
    [`${api}/me/library?uris=spotify:track:${trackId}`, 'DELETE'],
  ]);
});

it('lists own playlists from every page and adds the track to one', async () => {
  const own = { id: 'mine', name: 'Rock', owner: { id: 'me' } };
  const request = stubFetch(
    Response.json({ id: 'me' }),
    Response.json({ items: [{ id: 'followed', owner: { id: 'another' } }], next: `${api}/page-2` }),
    Response.json({ items: [own], next: null }),
    new Response(),
  );
  const library = new SpotifyLibrary('token', Infinity);
  expect(await library.ownPlaylists()).toEqual([own]);
  await library.addToPlaylist(trackId, own.id);
  expect(request).toHaveBeenLastCalledWith(`${api}/playlists/mine/items`, expect.objectContaining({
    method: 'POST', body: JSON.stringify({ uris: [`spotify:track:${trackId}`] }),
  }));
});

it('skips null playlists', async () => {
  const own = { id: 'mine', name: 'Rock', owner: { id: 'me' } };
  stubFetch(Response.json({ id: 'me' }), Response.json({ items: [null, own], next: null }));
  expect(await new SpotifyLibrary('token', Infinity).ownPlaylists()).toEqual([own]);
});

it('expires when Spotify rejects the token', async () => {
  stubFetch(new Response(null, { status: 401 }));
  const library = new SpotifyLibrary('token', Infinity);
  await expect(library.setLiked(trackId, true)).rejects.toThrow('401');
  expect(library.expired).toBe(true);
});
