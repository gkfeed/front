import { hostnameOf } from './feedItemUrls';

/** Only bare channel pages are streams; deeper paths are videos and clips. */
export function getKickChannel(url: URL): string | null {
  if (hostnameOf(url) !== 'kick.com') return null;
  return /^\/([\w-]+)\/?$/.exec(url.pathname)?.[1] ?? null;
}
