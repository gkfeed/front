import { instagramProfileTitle } from './feedCreator';
import { hostnameOf, parseUrl } from './feedItemUrls';

const TELEGRAM_ROUTES = new Set([
  'addemoji', 'addlist', 'addstickers', 'boost', 'c', 'confirmphone', 'contact', 'giftcode',
  'invoice', 'iv', 'joinchat', 'login', 'proxy', 's', 'setlanguage', 'share', 'socks', 'web',
]);

export function feedSourceLabel(address: string): string {
  const fallback = address.replace(/^https?:\/\//i, '').replace(/^www\./i, '');
  const url = parseUrl(address);
  if (!url || !/^https?:$/.test(url.protocol) || url.port || url.username || url.password) return fallback;

  const path = url.pathname.slice(1).replace(/\/$/, '');
  switch (hostnameOf(url)) {
    case 'tiktok.com':
      return /^@[\w.]+$/.test(path) ? path : fallback;
    case 'instagram.com': {
      const account = instagramProfileTitle(url);
      return account ? `@${account}` : fallback;
    }
    case 'youtube.com':
    case 'm.youtube.com':
      return /^(?:@[^/]+|(?:channel|user|c)\/[\w.-]+)(?:\/[\w-]+)?$/.test(path) ? path : fallback;
    case 'telegram.me':
    case 't.me': {
      const channel = /^(?:s\/)?([a-z][a-z0-9_]*)$/i.exec(path)?.[1];
      return channel && !TELEGRAM_ROUTES.has(channel.toLowerCase()) ? `@${channel}` : fallback;
    }
    case 'reddit.com':
    case 'old.reddit.com':
      return /^(?:r|u|user)\/[\w-]+(?:\/(?:hot|new|top|rising|controversial|submitted|comments))?$/i.test(path)
        ? path : fallback;
    default:
      return fallback;
  }
}
