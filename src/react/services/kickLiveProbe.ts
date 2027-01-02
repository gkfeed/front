import {
  combineAbortSignals,
  createTimeoutSignal,
  DEFAULT_REQUEST_TIMEOUT_MS,
} from '../platform/requestTimeout';

/** Returns the current stream title, or null while the channel is offline. */
export async function probeKickStream(channel: string, signal?: AbortSignal): Promise<{ title: string } | null> {
  const timeout = createTimeoutSignal(DEFAULT_REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`https://kick.com/api/v2/channels/${encodeURIComponent(channel)}/livestream`, {
      cache: 'no-store',
      signal: combineAbortSignals(signal, timeout.signal),
    });
    // A renamed or removed channel cannot be live.
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`Kick livestream returned ${response.status}`);

    const payload = await response.json() as { data?: { session_title?: unknown } | null } | null;
    const stream = payload?.data;
    if (stream === null) return null;
    if (typeof stream?.session_title !== 'string') throw new Error('Invalid Kick livestream response');
    return { title: stream.session_title };
  } finally {
    timeout.dispose();
  }
}
