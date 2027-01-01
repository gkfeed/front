import { getTikTokMediaCookie, isTikTokDirectMediaHost } from '../tiktokDirectPlayback.js';
import { TIKTOK_DIRECT_USER_AGENT } from '../tiktokWebPost.js';
import { isTikTokMediaUrl } from '../../shared/tiktokContracts.js';
import type { RequestExecutionContext } from '../application/requestExecutionContext.js';
import type { PreviewVideo } from '../application/previewContracts.js';
import { PreviewError } from './errors.js';
import { fetchMediaStream, rejectMedia, toPreviewVideo } from './mediaStream.js';

export async function fetchTikTokMedia(input: string, range: string | undefined, context: RequestExecutionContext): Promise<PreviewVideo> {
  if (!isTikTokMediaUrl(input)) throw new PreviewError('Invalid TikTok media URL', 'invalid_url');
  if (range && !/^bytes=\d*-\d*$/.test(range)) throw new PreviewError('Invalid media byte range', 'invalid_range');
  const url = new URL(input);
  const cookie = isTikTokDirectMediaHost(url.hostname) ? getTikTokMediaCookie(input) : undefined;
  if (isTikTokDirectMediaHost(url.hostname) && !cookie) throw new PreviewError('TikTok media session expired', 'upstream_error');
  const media = await fetchMediaStream('TikTok', url, { ...(range ? { range } : {}), ...(cookie ? { cookie, referer: 'https://www.tiktok.com/', 'user-agent': TIKTOK_DIRECT_USER_AGENT } : {}) }, context);
  if (!/^(video|audio)\//.test(media.contentType)) rejectMedia(media, 'TikTok media stream unavailable', 'upstream_error');
  return toPreviewVideo(media);
}
