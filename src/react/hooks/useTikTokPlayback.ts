import type { TikTokPlaybackPreview } from '../../../shared/tiktokContracts';
import { useEffect, useState } from 'react';
import { BffHttpError, isTransientBffError } from '../services/bffClient';
import { tikTokDiagnostic } from '../services/readerDiagnostics';
import { fetchTikTokPlayback, getCachedTikTokPlayback } from '../services/tiktokPlayback';

/** The player is keyed by post URL so a new post starts with its own cached metadata. */
export function useTikTokPlayback(href: string) {
  const [initialPlayback] = useState(() => getCachedTikTokPlayback(href) ?? null);
  const [playback, setPlayback] = useState<TikTokPlaybackPreview | null>(initialPlayback);
  const [unavailable, setUnavailable] = useState(false);
  const [regionRestricted, setRegionRestricted] = useState(false);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    tikTokDiagnostic('visible-start', href);
    if (initialPlayback) {
      tikTokDiagnostic('visible-metadata-ready', href, 'cache');
      return undefined;
    }
    const controller = new AbortController();
    let retryTimer: number | undefined;
    const slowTimer = window.setTimeout(() => {
      tikTokDiagnostic('visible-loading-slow', href);
      setSlow(true);
    }, 2_000);
    const load = (retry: boolean) => void fetchTikTokPlayback(href, controller.signal).then((result) => {
      if (!controller.signal.aborted) {
        window.clearTimeout(slowTimer);
        tikTokDiagnostic('visible-metadata-ready', href);
        setPlayback(result);
      }
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      if (!retry && isTransientBffError(error)) {
        tikTokDiagnostic('visible-metadata-retry', href);
        retryTimer = window.setTimeout(() => load(true), 500);
      } else {
        window.clearTimeout(slowTimer);
        tikTokDiagnostic('visible-metadata-error', href);
        if (error instanceof BffHttpError && error.status === 451) setRegionRestricted(true);
        else setUnavailable(true);
      }
    });
    load(false);
    return () => {
      controller.abort();
      window.clearTimeout(slowTimer);
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
    };
  }, [href, initialPlayback]);

  return { playback, unavailable, regionRestricted, slow, onPlaybackError: () => setUnavailable(true) };
}
