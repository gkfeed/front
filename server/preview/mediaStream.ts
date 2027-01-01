import { Readable } from 'node:stream';

import type { PreviewVideo } from '../application/previewContracts.js';
import type { RequestExecutionContext } from '../application/requestExecutionContext.js';
import { requestPublicHttp, type PublicHttpResponse } from '../publicHttp.js';
import { readBoundedText } from './boundedStreamReader.js';
import { PreviewError } from './errors.js';
import { throwPublicUrlError } from './remoteHttp.js';

const MAX_PLAYLIST_BYTES = 1_000_000;
const PLAYLIST_CONTENT_TYPES = ['application/vnd.apple.mpegurl', 'application/x-mpegurl', 'audio/mpegurl'];

type UpstreamMedia = PublicHttpResponse & Pick<PreviewVideo, 'status' | 'contentType'>;

export async function fetchMediaStream(
  provider: string,
  url: URL,
  headers: Record<string, string>,
  context: RequestExecutionContext,
): Promise<UpstreamMedia> {
  const response = await requestPublicHttp(url, headers, context, { streamBody: true })
    .catch((error: unknown) => throwMediaFetchError(provider, error));
  const { status } = response;
  if (status !== 200 && status !== 206) {
    response.body.destroy();
    throw new PreviewError(`${provider} returned HTTP ${status} for the media stream`, 'upstream_error');
  }
  const contentType = response.headers['content-type']?.toString().split(';')[0]?.trim().toLowerCase() ?? '';
  return { ...response, status, contentType };
}

export function throwMediaFetchError(provider: string, error: unknown): never {
  if (error instanceof PreviewError) throw error;
  throwPublicUrlError(error);
  throw new PreviewError(`The ${provider} stream could not be fetched`, 'fetch_failed');
}

export function rejectMedia(media: UpstreamMedia, message: string, kind: string): never {
  media.body.destroy();
  throw new PreviewError(message, kind);
}

export function toPreviewVideo({ body, status, contentType, headers }: UpstreamMedia): PreviewVideo {
  return {
    body, status, contentType,
    acceptRanges: headers['accept-ranges']?.toString() ?? 'bytes',
    ...(headers['content-length'] ? { contentLength: headers['content-length'].toString() } : {}),
    ...(headers['content-range'] ? { contentRange: headers['content-range'].toString() } : {}),
  };
}

export function isHlsPlaylist(media: UpstreamMedia): boolean {
  return PLAYLIST_CONTENT_TYPES.includes(media.contentType);
}

/** `proxyResource` must throw for any URL outside the provider's allowlist. */
export async function proxyHlsPlaylist(
  provider: string,
  media: UpstreamMedia,
  playlistUrl: URL,
  proxyResource: (url: string) => string,
): Promise<PreviewVideo> {
  const notPlaylist = `${provider} did not return an HLS playlist`;
  if (media.status !== 200 || !isHlsPlaylist(media)) rejectMedia(media, notPlaylist, 'invalid_video');
  const playlist = await readBoundedText(media.body, {
    maximumBytes: MAX_PLAYLIST_BYTES,
    tooLarge: () => new PreviewError(`The ${provider} playlist is too large`, 'response_too_large'),
    onLimit: () => media.body.destroy(),
  }).catch((error: unknown) => throwMediaFetchError(provider, error));
  if (!playlist.startsWith('#EXTM3U')) rejectMedia(media, notPlaylist, 'invalid_video');

  const rewriteResource = (resource: string): string => {
    try {
      return proxyResource(new URL(resource, playlistUrl).href);
    } catch {
      // The client's URL was valid; the playlist it points to was not.
      return rejectMedia(media, `Invalid ${provider} HLS resource URL`, 'invalid_video');
    }
  };
  const rewritten = playlist.split('\n').map((line) => {
    const value = line.trim();
    if (!value) return line;
    if (!value.startsWith('#')) return rewriteResource(value);
    if (!value.startsWith('#EXT-X-')) return line;
    return line.replace(/([:,])URI="([^"]*)"/g, (_match, separator: string, resource: string) => (
      `${separator}URI="${rewriteResource(resource)}"`
    ));
  }).join('\n');
  return {
    body: Readable.from([rewritten]),
    status: 200,
    contentType: 'application/vnd.apple.mpegurl',
    acceptRanges: 'none',
    contentLength: String(Buffer.byteLength(rewritten)),
  };
}
