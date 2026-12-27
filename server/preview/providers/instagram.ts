import { isRecord } from '../../../shared/valueGuards.js';
import { parseAssignedJson } from '../../assignedJson.js';
import { decodeHtml } from '../html.js';
import { isInstagramMediaUrl } from '../../../shared/urlRules.js';
import type { OpenGraphProviderAdapter } from '../openGraphProviderAdapter.js';
import { fetchHtml } from '../pageFetcher.js';
import { parseOpenGraph } from '../openGraphParser.js';
import { TWITTERBOT_USER_AGENT } from '../previewFetchers.js';

export const instagramOpenGraphAdapter: OpenGraphProviderAdapter = {
  matches: isInstagramMediaUrl,
  async fetch(requestedUrl, context) {
    const embedUrl = new URL(requestedUrl.href);
    embedUrl.protocol = 'https:';
    embedUrl.hostname = 'www.instagram.com';
    embedUrl.search = '';
    embedUrl.hash = '';
    embedUrl.pathname = `${embedUrl.pathname
      .replace(/^\/reels\//i, '/reel/')
      .replace(/\/$/, '')}/embed/`;
    const page = await fetchHtml(embedUrl, TWITTERBOT_USER_AGENT, {}, context);
    return parseInstagramOpenGraph(page.html, requestedUrl);
  },
  parse: parseInstagramOpenGraph,
};

function parseInstagramOpenGraph(html: string, pageUrl: URL) {
  const preview = parseOpenGraph(html, pageUrl);
  const media = parseInstagramEmbedMedia(html);
  if (!media) return preview;
  return {
    ...preview,
    image: preview.image ?? media.imageUrl,
    video: preview.video ?? media.videoUrl,
    type: media.type,
  };
}

export function parseInstagramEmbedMedia(
  html: string,
): { type: 'video' | 'photo'; videoUrl: string | null; imageUrl: string | null } | null {
  const media = findInstagramMedia(html);
  if (!isRecord(media)) return null;

  const imageUrl = decodeInstagramMediaUrl(media.display_url);
  const versions = Array.isArray(media.video_versions) ? media.video_versions : [];
  if (media.is_video === true || media.media_type === 2 || versions.length) {
    const version = versions.find((item) => isRecord(item) && typeof item.url === 'string');
    return {
      type: 'video',
      videoUrl: decodeInstagramMediaUrl(media.video_url ?? version?.url),
      imageUrl,
    };
  }
  if (media.is_video === false || media.media_type === 1) {
    return { type: 'photo', videoUrl: null, imageUrl };
  }
  return null;
}

function findInstagramMedia(html: string): unknown {
  for (const key of ['shortcode_media', 'xdt_api__v1__media__shortcode__web_info', 'video_versions']) {
    const marker = '"' + key + '"';
    const escaped = '\\"' + key + '\\"';
    const index = html.indexOf(marker);
    const escapedIndex = index < 0 ? html.indexOf(escaped) : -1;
    if (index < 0 && escapedIndex < 0) continue;

    const value = index >= 0
      ? html.slice(index + marker.length)
      : html.slice(escapedIndex + escaped.length).replace(/\\(["\\])/g, '$1');

    // Never skip a missing media object and pick up a later recommendation.
    if (key === 'video_versions') {
      if (!/^\s*:\s*\[\s*\{/.test(value)) return null;
      const version = parseAssignedJson(value, ':');
      return isRecord(version) ? { video_versions: [version] } : null;
    }
    if (!/^\s*:\s*\{/.test(value)) return null;
    const media = parseAssignedJson(value, ':');
    if (key === 'shortcode_media') return media;
    return isRecord(media) && Array.isArray(media.items) ? media.items[0] : null;
  }
  return null;
}

function decodeInstagramMediaUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !value) return null;
  const decodedUrl = decodeHtml(value.replace(/\\\//g, '/').replace(/\\u0026/gi, '&'));

  let url: URL;
  try {
    url = new URL(decodedUrl);
  } catch {
    return null;
  }
  return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
}
