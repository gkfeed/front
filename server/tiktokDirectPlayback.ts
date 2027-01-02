import { isTikTokAvatarUrl, isTikTokMediaUrl, type TikTokPlaybackPreview } from '../shared/tiktokContracts.js';
import { isRecord } from '../shared/valueGuards.js';
import { normalizeExternalText } from '../shared/text.js';
import type { RequestExecutionContext } from './application/requestExecutionContext.js';
import { discardResponseBody, requestPublicHttp } from './publicHttp.js';
import { PreviewError } from './preview/errors.js';
import { createTikTokWebContext, fetchTikTokWebPost, readTikTokPostItem, TIKTOK_DIRECT_USER_AGENT } from './tiktokWebPost.js';

const sessions = new Map<string, { cookie: string; expires: number }>();
const SESSION_LIFETIME_MS = 60 * 60 * 1000;
const MAX_SESSIONS = 500;

/** Only return an anonymous session for the exact media URL obtained from TikTok. */
export function getTikTokMediaCookie(url: string): string | undefined {
  const session = sessions.get(url);
  if (!session) return undefined;
  if (session.expires <= Date.now()) { sessions.delete(url); return undefined; }
  return session.cookie;
}

export async function fetchTikTokDirectPlayback(post: URL, context?: RequestExecutionContext): Promise<TikTokPlaybackPreview | null> {
  const localContext = createTikTokWebContext(context);
  const preview = await fetchTikTokWebPost(post, localContext);
  if (!preview) return null;
  if ([10204, 10216, 10222].includes(Number(preview.data.statusCode))) {
    throw new PreviewError('TikTok post is not accessible', 'tiktok_post_unavailable');
  }
  // cross_border_violation: the post is hidden from the server's region, not removed.
  if (Number(preview.data.statusCode) === 10231) {
    throw new PreviewError('TikTok post is not available in the server region', 'tiktok_region_restricted');
  }
  const item = readTikTokPostItem(preview.data, post);
  if (!item) return null;
  const author = isRecord(item.author) ? item.author : null;
  const authorDetails = author ? { author: {
    name: typeof author.nickname === 'string' ? normalizeExternalText(author.nickname) || null : null,
    username: typeof author.uniqueId === 'string' ? normalizeExternalText(author.uniqueId) || null : null,
    avatarUrl: isTikTokAvatarUrl(author.avatarThumb) ? author.avatarThumb : null,
  } } : {};
  if (isRecord(item.imagePost)) {
    if (!Array.isArray(item.imagePost.images) || item.imagePost.images.length === 0
      || item.imagePost.images.length > 100) return null;
    const imageUrls = item.imagePost.images.map((image: unknown) => {
      if (!isRecord(image) || !isRecord(image.imageURL) || !Array.isArray(image.imageURL.urlList)) return undefined;
      return image.imageURL.urlList.find(isTikTokMediaUrl);
    });
    if (!imageUrls.every((url: unknown): url is string => typeof url === 'string')) return null;
    const audioUrl = isRecord(item.music) && isTikTokMediaUrl(item.music.playUrl) ? item.music.playUrl : undefined;
    return { imageUrls, ...(audioUrl ? { videoUrl: audioUrl } : {}), ...authorDetails };
  }
  const cookie = preview.cookies?.find((entry) => entry.startsWith('tt_chain_token='))?.split(';', 1)[0];
  if (!cookie || !/^tt_chain_token=[A-Za-z0-9%._~+=/-]+$/.test(cookie) || !isRecord(item.video)) return null;
  const formats = Array.isArray(item.video.bitrateInfo) ? item.video.bitrateInfo : [];
  const candidates = formats.flatMap((format) => {
    if (!isRecord(format) || !isRecord(format.PlayAddr) || !Array.isArray(format.PlayAddr.UrlList)) return [];
    if (typeof format.CodecType === 'string' && !/^(?:h264|avc)/i.test(format.CodecType)) return [];
    return format.PlayAddr.UrlList.filter(isTikTokMediaUrl);
  });
  let videoUrl: string | undefined;
  for (const candidate of candidates) {
    if (!isTikTokDirectMediaHost(new URL(candidate).hostname)) continue;
    try {
      const probe = await requestPublicHttp(new URL(candidate), {
        range: 'bytes=0-0', cookie, referer: 'https://www.tiktok.com/', 'user-agent': TIKTOK_DIRECT_USER_AGENT,
      }, localContext, { streamBody: true });
      const contentType = probe.headers['content-type']?.toString().toLowerCase() ?? '';
      discardResponseBody(probe.body);
      if ((probe.status === 200 || probe.status === 206) && contentType.startsWith('video/')) {
        videoUrl = candidate;
        break;
      }
    } catch {
      if (localContext.signal.aborted) break;
    }
  }
  if (!videoUrl) return null;
  if (sessions.size >= MAX_SESSIONS) sessions.delete(sessions.keys().next().value!);
  sessions.set(videoUrl, { cookie, expires: Date.now() + SESSION_LIFETIME_MS });
  return { videoUrl, ...authorDetails };
}

export function isTikTokDirectMediaHost(hostname: string): boolean {
  return /^v\d+-webapp(?:-prime)?\.tiktok\.com$/.test(hostname);
}
