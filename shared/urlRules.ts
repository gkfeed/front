const HTTP_PROTOCOLS = new Set(['http:', 'https:']);
const TIKTOK_HOSTS = ['tiktok.com'] as const;
const YOUTUBE_HOSTS = new Set(['youtube.com', 'm.youtube.com']);
const VK_HOSTS = ['vk.com', 'vk.ru', 'vkvideo.ru'] as const;
const VK_IMAGE_HOSTS = ['vkuserphoto.ru', 'userapi.com'] as const;
const REDDIT_VIDEO_HOST = 'v.redd.it';
const HLTV_MATCH_PATH = /^\/matches\/\d+(?:\/|$)/;
const ONEFOOTBALL_MATCH_PATH = /^\/[^/]+\/(?:match|spiel|partido|partita)\/\d+(?:\/|$)/i;
const LIQUIPEDIA_MATCH_PATH = /\/Match(?::|%3A)/i;
const TIKTOK_VIDEO_PATH = /\/(?:video|v)\/\d+(?:\/|$)/;
const REDDIT_VIDEO_PATH = /^\/[\w-]+(?:\/(?:DASH_[^/]+\.mp4|HLSPlaylist\.m3u8))?\/?$/i;
const INSTAGRAM_MEDIA_PATH = /^\/(?:p|reel|reels|tv)\/[A-Za-z0-9_-]{1,64}\/?$/i;
const MATRESHKA_VIDEO_PATH = /^\/(?:video|embed\/video)\/([A-Za-z0-9_-]{1,64})\/?$/i;

export function normalizeHostname(hostname: string): string {
  return hostname.replace(/^www\./, '').toLowerCase();
}

function isHostnameOrSubdomain(hostname: string, domains: readonly string[]): boolean {
  const normalized = normalizeHostname(hostname);
  return domains.some((domain) => normalized === domain || normalized.endsWith(`.${domain}`));
}

export function isHltvMatchUrl(url: URL): boolean {
  return normalizeHostname(url.hostname) === 'hltv.org'
    && HLTV_MATCH_PATH.test(url.pathname);
}

export function isOneFootballMatchUrl(url: URL): boolean {
  return HTTP_PROTOCOLS.has(url.protocol)
    && normalizeHostname(url.hostname) === 'onefootball.com'
    && ONEFOOTBALL_MATCH_PATH.test(url.pathname);
}

export function isTikTokVideoUrl(url: URL): boolean {
  return HTTP_PROTOCOLS.has(url.protocol)
    && isHostnameOrSubdomain(url.hostname, TIKTOK_HOSTS)
    && TIKTOK_VIDEO_PATH.test(url.pathname);
}

export function getYoutubeVideoIdFromUrl(url: URL): string | null {
  const hostname = normalizeHostname(url.hostname);
  let videoId: string | null = null;

  if (hostname === 'youtu.be') {
    videoId = url.pathname.split('/').filter(Boolean)[0] ?? null;
  } else if (YOUTUBE_HOSTS.has(hostname)) {
    if (url.pathname === '/watch') videoId = url.searchParams.get('v');
    if (/^\/(?:shorts|embed)\//.test(url.pathname)) {
      videoId = url.pathname.split('/')[2] ?? null;
    }
  }

  return videoId && /^[\w-]{6,}$/.test(videoId) ? videoId : null;
}

export function isYoutubeVideoUrl(url: URL): boolean {
  return HTTP_PROTOCOLS.has(url.protocol) && getYoutubeVideoIdFromUrl(url) !== null;
}

export function isRedditVideoUrl(url: URL): boolean {
  return HTTP_PROTOCOLS.has(url.protocol)
    && normalizeHostname(url.hostname) === REDDIT_VIDEO_HOST
    && REDDIT_VIDEO_PATH.test(url.pathname);
}

export function isLiquipediaMatchUrl(url: URL): boolean {
  return normalizeHostname(url.hostname) === 'liquipedia.net'
    && LIQUIPEDIA_MATCH_PATH.test(url.pathname);
}

export function isVkHost(hostname: string): boolean {
  return isHostnameOrSubdomain(hostname, VK_HOSTS);
}

export function normalizeVkWallPostUrl(source: string): string {
  let url: URL;
  try {
    url = new URL(source);
  } catch {
    return source;
  }

  if (
    !HTTP_PROTOCOLS.has(url.protocol)
    || !['vk.ru', 'www.vk.ru', 'm.vk.ru'].includes(url.hostname.toLowerCase())
    || !/^\/wall-?\d+_\d+\/?$/i.test(url.pathname)
    || url.username
    || url.password
    || url.port
  ) return source;

  url.protocol = 'https:';
  url.hostname = 'vk.com';
  return url.href;
}

const SHIKIMORI_ANIME_PATH = /^\/animes\/[a-z]?\d+(?:[-/?#]|$)/i;

export function isShikimoriAnimeUrl(url: URL): boolean {
  return ['shikimori.io', 'shikimori.one'].includes(normalizeHostname(url.hostname))
    && SHIKIMORI_ANIME_PATH.test(url.pathname);
}

export function normalizeShikimoriAnimeUrl(source: string): string {
  let url: URL;
  try {
    url = new URL(source, SHIKIMORI_ANIME_PATH.test(source)
      ? 'https://shikimori.io'
      : undefined);
  } catch {
    return source;
  }

  if (
    !HTTP_PROTOCOLS.has(url.protocol)
    || !isShikimoriAnimeUrl(url)
    || url.username
    || url.password
    || url.port
  ) return source;

  // The legacy .one host can time out instead of redirecting to the current site.
  url.protocol = 'https:';
  url.hostname = 'shikimori.io';
  return url.href;
}

export function isVkImageHost(hostname: string): boolean {
  return isHostnameOrSubdomain(hostname, VK_IMAGE_HOSTS);
}

export function isInstagramMediaUrl(url: URL): boolean {
  return HTTP_PROTOCOLS.has(url.protocol)
    && normalizeHostname(url.hostname) === 'instagram.com'
    && !url.username
    && !url.password
    && !url.port
    && INSTAGRAM_MEDIA_PATH.test(url.pathname);
}

export function getMatreshkaVideoIdFromUrl(url: URL): string | null {
  if (
    url.protocol !== 'https:'
    || normalizeHostname(url.hostname) !== 'matreshka.tv'
    || url.username
    || url.password
    || url.port
  ) return null;
  return url.pathname.match(MATRESHKA_VIDEO_PATH)?.[1] ?? null;
}

export function isMatreshkaVideoUrl(url: URL): boolean {
  return getMatreshkaVideoIdFromUrl(url) !== null;
}

const SASFLIX_PUBLICATION_PATH = /^\/[a-z0-9_-]+\/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/?$/i;

export function isSasflixPublicationUrl(url: URL): boolean {
  return normalizeHostname(url.hostname) === 'sasflix.ru'
    && url.protocol === 'https:'
    && !url.username
    && !url.password
    && !url.port
    && SASFLIX_PUBLICATION_PATH.test(url.pathname);
}

export function getSasflixPublicationIdFromUrl(url: URL): string | null {
  if (!isSasflixPublicationUrl(url)) return null;
  return url.pathname.match(SASFLIX_PUBLICATION_PATH)?.[0].split('/').filter(Boolean).at(-1) ?? null;
}

export function isLiveballMatchUrl(url: URL): boolean {
  return HTTP_PROTOCOLS.has(url.protocol) && normalizeHostname(url.hostname) === 'liveball.sx'
    && /^\/match\/\d+\/?$/.test(url.pathname);
}
