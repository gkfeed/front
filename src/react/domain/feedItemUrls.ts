import {
  getMatreshkaVideoIdFromUrl,
  getSasflixPublicationIdFromUrl,
  getYoutubeVideoIdFromUrl,
  normalizeHostname,
} from '../../../shared/urlRules';

export function parseUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

export function hostnameOf(url: URL): string {
  return normalizeHostname(url.hostname);
}

export { isRedditVideoUrl, isVkHost, isVkImageHost } from '../../../shared/urlRules';

export function isRedditPlaceholder(src: string): boolean {
  const url = parseUrl(src);
  return Boolean(url && hostnameOf(url) === 'redditstatic.com'
    && /\/(?:new-icon|icon|reddit-logo|reddit-icon|favicon)(?:[-_]\d+x\d+)?\.(?:png|svg|ico)$/i.test(url.pathname));
}

export function isRedditUrl(url: URL | null): boolean {
  if (!url) return false;
  const hostname = hostnameOf(url);
  return hostname === 'reddit.com' || hostname.endsWith('.reddit.com');
}

export function isRezkaUrl(url: URL | null): boolean {
  if (!url) return false;
  const hostname = hostnameOf(url);
  return hostname === 'hdrezka.me' || hostname === 'rezka.ag';
}

/** Hosted story files such as gkupload's /files/<uuid> do not reveal whether they are a photo or a video. */
export function isExtensionlessUrl(url: URL | null): boolean {
  return url !== null && (url.protocol === 'https:' || url.protocol === 'http:')
    && !/\.[a-z0-9]+$/i.test(url.pathname);
}

export function isDirectImage(url: URL): boolean {
  return /\.(?:avif|gif|jpe?g|png|webp)$/i.test(url.pathname);
}

export function isDirectVideo(url: URL): boolean {
  return /\.(?:m4v|mov|mp4|webm)$/i.test(url.pathname);
}

export function isDirectVideoValue(value: string): boolean {
  return /\.(?:m4v|mov|mp4|webm)(?:$|[?#])/i.test(value);
}

export function getYoutubeVideoId(url: URL): string | null {
  return getYoutubeVideoIdFromUrl(url);
}

export function getMatreshkaVideoId(url: URL): string | null {
  return getMatreshkaVideoIdFromUrl(url);
}

export function getSasflixPublicationId(url: URL): string | null {
  return getSasflixPublicationIdFromUrl(url);
}

/** The parser marks an item that reports a failing feed with this fragment only. */
export function isFeedErrorLink(link: string): boolean {
  return link.endsWith('#feed-error');
}

/** The parser marks an item that reports a renamed Instagram profile with this fragment only. */
export function isFeedRenamedLink(link: string): boolean {
  return link.endsWith('#feed-renamed');
}

/** Parser messages about a feed itself. Their links lead to the source, not to a post. */
export function isFeedNoticeLink(link: string): boolean {
  return isFeedErrorLink(link) || isFeedRenamedLink(link);
}

export function isTelegramPost(link: string): boolean {
  const url = parseUrl(link);
  return !!url && !isFeedNoticeLink(link) && (url.protocol === 'https:' || url.protocol === 'http:')
    && url.hostname === 't.me' && !url.username && !url.password && !url.port
    && /^\/[a-z0-9_]+\/\d+\/?$/i.test(url.pathname);
}
