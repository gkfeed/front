import { afterEach, expect, it, vi } from 'vitest';
import { connectSpotify, SpotifyLibrary } from './spotifyLibrary';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const trackId = '11dFghVXANMlKmJXsNCbNl';
const api = 'https://api.spotify.com/v1';

function stubFetch(...responses: Response[]) {
  const request = vi.fn<typeof fetch>();
  responses.forEach((response) => request.mockResolvedValueOnce(response));
  vi.stubGlobal('fetch', request);
  return request;
}

function untilAborted(signal?: AbortSignal | null) {
  return new Promise<never>((_, reject) => {
    signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
  });
}

const hangingFetch: typeof fetch = (_, init) => untilAborted(init?.signal);
const stalledBody: typeof fetch = async (_, init) =>
  Object.assign(new Response(), { json: () => untilAborted(init?.signal) });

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

it.each([
  ['a read', (library: SpotifyLibrary) => library.isLiked(trackId)],
  ['a write', (library: SpotifyLibrary) => library.setLiked(trackId, true)],
])('rejects %s that Spotify never answers after 10 s', async (_, act) => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', hangingFetch);
  const settled = vi.fn();
  act(new SpotifyLibrary('token', Infinity)).then(settled, settled);
  await vi.advanceTimersByTimeAsync(9_999);
  expect(settled).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(settled).toHaveBeenCalledExactlyOnceWith(new Error('Spotify request timed out'));
});

it.each([
  ['isLiked', (library: SpotifyLibrary) => library.isLiked(trackId)],
  ['ownPlaylists', (library: SpotifyLibrary) => library.ownPlaylists()],
])('rejects %s when the response body stalls', async (_, act) => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', stalledBody);
  const settled = vi.fn();
  act(new SpotifyLibrary('token', Infinity)).then(settled, settled);
  await vi.advanceTimersByTimeAsync(10_000);
  expect(settled).toHaveBeenCalledExactlyOnceWith(new Error('Spotify request timed out'));
});

/** Starts a sign-in and returns the popup with a way to finish it. */
async function startSignIn() {
  vi.useFakeTimers();
  const page = Object.assign(new EventTarget(), {
    open: () => popup,
    setInterval: globalThis.setInterval,
    clearInterval: globalThis.clearInterval,
  });
  const popup = { closed: false, close: vi.fn(), location: { replace: vi.fn<(url: string) => void>() } };
  vi.stubGlobal('window', page);
  vi.stubGlobal('location', { origin: 'https://gkfeed.test' });
  const settled = vi.fn();
  connectSpotify('client').then(settled, settled);
  await vi.waitFor(() => expect(popup.location.replace).toHaveBeenCalled());
  const state = new URL(popup.location.replace.mock.calls[0]![0]).searchParams.get('state');
  const sendCode = () => page.dispatchEvent(Object.assign(new Event('message'), {
    origin: location.origin, source: popup, data: { state, code: 'code' },
  }));
  return { popup, sendCode, settled };
}

it.each([
  ['never answers', hangingFetch],
  ['stalls in the body', stalledBody],
])('rejects and closes the popup when the token exchange %s', async (_, request) => {
  vi.stubGlobal('fetch', request);
  const { popup, sendCode, settled } = await startSignIn();
  sendCode();
  await vi.advanceTimersByTimeAsync(9_999);
  expect(popup.close).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(settled).toHaveBeenCalledExactlyOnceWith(new Error('Spotify authorization timed out'));
  expect(popup.close).toHaveBeenCalledOnce();
});

it('does not limit the time the user spends in the popup', async () => {
  const request = stubFetch(Response.json({ access_token: 'token', expires_in: 3600 }));
  const { popup, sendCode, settled } = await startSignIn();
  await vi.advanceTimersByTimeAsync(5 * 60_000);
  expect(request).not.toHaveBeenCalled();
  expect(settled).not.toHaveBeenCalled();
  sendCode();
  await vi.advanceTimersByTimeAsync(0);
  expect(settled).toHaveBeenCalledExactlyOnceWith(expect.any(SpotifyLibrary));
  expect(popup.close).toHaveBeenCalledOnce();
});
