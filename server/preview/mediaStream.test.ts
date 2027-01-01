import { Readable } from 'node:stream';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createDetachedRequestExecutionContext } from '../application/requestExecutionContext.js';
import { toHttpErrorResponse } from '../http/httpErrorMapping.js';
import { PublicHttpError, requestPublicHttp } from '../publicHttp.js';
import { fetchSasflixMedia } from './sasflixMedia.js';
import { fetchTikTokMedia } from './tiktokMedia.js';
import { fetchVkVideoStream } from './vkVideo.js';

vi.mock('../publicHttp.js', async (importOriginal) => ({
  ...await importOriginal<typeof import('../publicHttp.js')>(),
  requestPublicHttp: vi.fn(),
}));

const context = createDetachedRequestExecutionContext();
const fetchVk = (url: string) => fetchVkVideoStream({ url, referer: 'https://vkvideo.ru/' }, undefined, context);
const fetchSasflix = (url: string) => fetchSasflixMedia(url, undefined, context);
const fetchTikTok = (url: string) => fetchTikTokMedia(url, undefined, context);

const vkPlaylist = 'https://vkvd653.okcdn.ru/video.m3u8';
const sasflixPlaylist = 'https://mirror.sasflix.ru/sasflix/a/video.m3u8';
const sasflixKey = 'https://mirror.sasflix.ru/sasflix/a/encryption.key';
const providers = [
  ['TikTok', fetchTikTok, 'https://v.tiktokcdn.com/video.mp4', 'upstream_error'],
  ['VK', fetchVk, 'https://cdn.example/video.mp4', 'invalid_video'],
  ['Sasflix', fetchSasflix, 'https://mirror.sasflix.ru/sasflix/a/video.ts', 'invalid_video'],
] as const;
const playlistProviders = [
  ['VK', fetchVk, vkPlaylist],
  ['Sasflix', fetchSasflix, sasflixPlaylist],
] as const;

function mockUpstream(body: Readable, contentType: string, status = 200) {
  vi.mocked(requestPublicHttp).mockResolvedValue({
    body, status, headers: { 'content-type': contentType },
  } as never);
  return body;
}

async function httpError(result: Promise<unknown>) {
  const error = await result.then(() => { throw new Error('Expected a rejection'); }, (reason: unknown) => reason);
  const { status, code } = toHttpErrorResponse(error);
  return { status, code };
}

beforeEach(() => vi.resetAllMocks());

describe.each(providers)('%s media stream errors', (_name, fetchMedia, url, wrongTypeCode) => {
  it.each([
    ['timeout', 502, 'fetch_failed'],
    ['network', 502, 'fetch_failed'],
    ['unresolvable', 422, 'unresolvable_host'],
    ['private', 403, 'private_url'],
  ] as const)('maps a %s failure to %i %s', async (reason, status, code) => {
    vi.mocked(requestPublicHttp).mockRejectedValue(new PublicHttpError(reason));
    expect(await httpError(fetchMedia(url))).toEqual({ status, code });
  });

  it('destroys the body of a bad upstream status', async () => {
    const body = mockUpstream(Readable.from(['x']), 'video/mp4', 404);
    expect(await httpError(fetchMedia(url))).toEqual({ status: 502, code: 'upstream_error' });
    expect(body.destroyed).toBe(true);
  });

  it('destroys the body of a wrong content type', async () => {
    const body = mockUpstream(Readable.from(['x']), 'text/html');
    expect(await httpError(fetchMedia(url))).toMatchObject({ code: wrongTypeCode });
    expect(body.destroyed).toBe(true);
  });
});

describe.each(playlistProviders)('%s playlist errors', (_name, fetchMedia, url) => {
  it.each([
    ['no #EXTM3U header', 'video.ts\n'],
    ['a malformed resource line', '#EXTM3U\nhttps://[bad\n'],
    ['a malformed URI attribute', '#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="https://[bad"\n'],
    ['a disallowed resource line', '#EXTM3U\nhttps://example.com/video.ts\n'],
    ['a disallowed URI attribute', '#EXTM3U\n#EXT-X-MAP:URI="http://127.0.0.1/init.mp4"\n'],
    ['a non-HTTP resource', '#EXTM3U\nfile:///etc/passwd\n'],
  ])('maps %s to 422 invalid_video', async (_case, playlist) => {
    const body = mockUpstream(Readable.from([playlist]), 'application/x-mpegurl');
    expect(await httpError(fetchMedia(url))).toEqual({ status: 422, code: 'invalid_video' });
    expect(body.destroyed).toBe(true);
  });

  it('rejects a partial playlist without reading it', async () => {
    const read = vi.fn();
    const body = mockUpstream(new Readable({ read }), 'application/x-mpegurl', 206);
    expect(await httpError(fetchMedia(url))).toEqual({ status: 422, code: 'invalid_video' });
    expect(read).not.toHaveBeenCalled();
    expect(body.destroyed).toBe(true);
  });

  it('bounds the playlist size', async () => {
    const body = mockUpstream(Readable.from(['#EXTM3U\n', 'x'.repeat(1_000_000)]), 'application/x-mpegurl');
    expect(await httpError(fetchMedia(url))).toEqual({ status: 422, code: 'response_too_large' });
    expect(body.destroyed).toBe(true);
  });
});

it.each([
  ['VK playlist', fetchVk, vkPlaylist, 'application/x-mpegurl'],
  ['Sasflix playlist', fetchSasflix, sasflixPlaylist, 'application/x-mpegurl'],
  ['Sasflix key', fetchSasflix, sasflixKey, 'application/octet-stream'],
] as const)('maps a timeout while reading a %s to 502 fetch_failed', async (_name, fetchMedia, url, contentType) => {
  mockUpstream(new Readable({ read() { this.destroy(new PublicHttpError('timeout')); } }), contentType);
  expect(await httpError(fetchMedia(url))).toEqual({ status: 502, code: 'fetch_failed' });
});

it.each([
  ['TikTok', fetchTikTok, 'https://[bad', 'invalid_url'],
  ['TikTok', fetchTikTok, 'https://example.com/video.mp4', 'invalid_url'],
  ['VK', fetchVk, 'https://[bad', 'invalid_url'],
  ['Sasflix', fetchSasflix, 'https://[bad', 'invalid_url'],
  ['Sasflix', fetchSasflix, 'https://example.com/video.ts', 'invalid_sasflix_media'],
] as const)('keeps 400 for an invalid client URL: %s %#', async (_name, fetchMedia, url, code) => {
  expect(await httpError(fetchMedia(url))).toEqual({ status: 400, code });
  expect(requestPublicHttp).not.toHaveBeenCalled();
});
