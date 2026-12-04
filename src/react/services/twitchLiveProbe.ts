import { getFeedItemPreview } from '../domain/feedItemLocalPreview';
import type { FeedItem } from '../types';
import {
  combineAbortSignals,
  createTimeoutSignal,
  DEFAULT_REQUEST_TIMEOUT_MS,
} from '../platform/requestTimeout';

const OFFLINE_PREVIEW_PATH = /\/404_preview-\d+x\d+\.jpg$/i;

export async function probeTwitchStreamLive(item: FeedItem, signal?: AbortSignal): Promise<boolean> {
  const preview = getFeedItemPreview(item);
  if (!preview) return false;

  const timeout = createTimeoutSignal(DEFAULT_REQUEST_TIMEOUT_MS);
  const requestSignal = combineAbortSignals(signal, timeout.signal);
  try {
    const response = await fetch(toProbeUrl(preview.src), {
      cache: 'no-store',
      redirect: 'follow',
      signal: requestSignal,
    });
    if (!response.ok) throw new Error(`Twitch preview returned ${response.status}`);

    const finalUrl = new URL(response.url);
    return !OFFLINE_PREVIEW_PATH.test(finalUrl.pathname);
  } finally {
    timeout.dispose();
  }
}

function toProbeUrl(previewUrl: string): string {
  const url = new URL(previewUrl);
  url.pathname = url.pathname.replace(/-\d+x\d+\.jpg$/i, '-440x248.jpg');
  url.searchParams.set('gkfeed-live-check', String(Math.floor(Date.now() / 60_000)));
  return url.href;
}
