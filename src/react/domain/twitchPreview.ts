import type { FeedItemPreview } from './feedItemPreviewTypes';
import { hostnameOf } from './feedItemUrls';

const TWITCH_THUMBNAIL_BASE_URL = 'https://static-cdn.jtvnw.net/previews-ttv/';
export const TWITCH_THUMBNAIL_REFRESH_MS = 5 * 60_000;

export function getTwitchChannel(url: URL): string | null {
  if (hostnameOf(url) !== 'twitch.tv') return null;
  return url.pathname.split('/').filter(Boolean)[0] ?? null;
}

export function getTwitchStreamTitle(title: string, channel: string): string {
  const normalizedTitle = title.trim();
  const prefix = new RegExp(`^${escapeRegExp(channel)}\\s*:\\s*`, 'i');
  return normalizedTitle.replace(prefix, '').trim() || normalizedTitle;
}

export function getTwitchPreview(url: URL): FeedItemPreview | null {
  const channel = getTwitchChannel(url);
  if (!channel) return null;

  return {
    src: `${TWITCH_THUMBNAIL_BASE_URL}live_user_${encodeURIComponent(channel)}-1920x1080.jpg`,
    alt: { kind: 'twitch', channel },
  };
}

export function getTwitchThumbnailUrl(src: string, version: number): string {
  if (!src.startsWith(TWITCH_THUMBNAIL_BASE_URL)) return src;

  const url = new URL(src);
  url.searchParams.set('gkfeed-preview', String(version));
  return url.href;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
