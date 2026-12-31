import { hostnameOf, isFeedRenamedLink, parseUrl } from './feedItemUrls';

export type InstagramProfile = { name: string; url: string };

const PROFILE_PATH = /^\/([a-z0-9._]{1,30})\/?$/i;
const RESERVED_NAMES: ReadonlySet<string> = new Set([
  'about', 'accounts', 'api', 'challenge', 'developer', 'direct', 'emails', 'explore', 'legal',
  'oauth', 'p', 'reel', 'reels', 'stories', 'tv', 'web',
]);

/** Item links are external data, so anything except a plain Instagram profile is rejected. */
export function getRenamedInstagramProfile(link: string): InstagramProfile | null {
  const url = isFeedRenamedLink(link) ? parseUrl(link) : null;
  if (!url || url.protocol !== 'https:' || hostnameOf(url) !== 'instagram.com'
    || url.username || url.password || url.port || url.search || url.hash !== '#feed-renamed') return null;
  const name = PROFILE_PATH.exec(url.pathname)?.[1];
  if (!name || RESERVED_NAMES.has(name.toLowerCase())) return null;
  return { name, url: `https://www.instagram.com/${name}` };
}
