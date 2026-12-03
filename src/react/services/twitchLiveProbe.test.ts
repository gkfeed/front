// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';

import { probeTwitchStreamLive } from './twitchLiveProbe';

const TWITCH_ITEM = {
  id: 10,
  feedId: 2,
  link: 'https://www.twitch.tv/some_channel',
  title: 'Some channel is live',
  text: '',
};

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe('Twitch live probe', () => {
  it('treats a direct Twitch preview response as live', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      url: 'https://static-cdn.jtvnw.net/previews-ttv/live_user_some_channel-440x248.jpg',
    }));

    await expect(probeTwitchStreamLive(TWITCH_ITEM)).resolves.toBe(true);
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/live_user_some_channel-440x248\.jpg\?gkfeed-live-check=\d+/),
      {
        cache: 'no-store',
        redirect: 'follow',
        signal: expect.any(AbortSignal),
      },
    );
  });

  it('recognizes Twitch’s redirected offline placeholder', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      url: 'https://static-cdn.jtvnw.net/ttv-static/404_preview-440x248.jpg',
    }));

    await expect(probeTwitchStreamLive(TWITCH_ITEM)).resolves.toBe(false);
  });

  it('reports a failed Twitch check to the caller', async () => {
    const error = new Error('network error');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(error));

    await expect(probeTwitchStreamLive(TWITCH_ITEM)).rejects.toBe(error);
  });

  it('releases a probe when the caller aborts a pending request', async () => {
    const controller = new AbortController();
    let requestSignal: AbortSignal | undefined;
    vi.stubGlobal('fetch', vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      requestSignal = init?.signal ?? undefined;
      return new Promise((_resolve, reject) => {
        requestSignal?.addEventListener('abort', () => {
          reject(new DOMException('The operation was aborted', 'AbortError'));
        }, { once: true });
      });
    }));

    const request = expect(probeTwitchStreamLive(TWITCH_ITEM, controller.signal))
      .rejects.toMatchObject({ name: 'AbortError' });
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    controller.abort();

    await request;
    expect(requestSignal?.aborted).toBe(true);
  });

  it('releases a probe when its timeout aborts a pending request', async () => {
    vi.useFakeTimers();
    try {
      let requestSignal: AbortSignal | undefined;
      vi.stubGlobal('fetch', vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
        requestSignal = init?.signal ?? undefined;
        return new Promise((_resolve, reject) => {
          requestSignal?.addEventListener('abort', () => {
            reject(new DOMException('The operation was aborted', 'AbortError'));
          }, { once: true });
        });
      }));

      const request = expect(probeTwitchStreamLive(TWITCH_ITEM))
        .rejects.toMatchObject({ name: 'AbortError' });
      await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
      await vi.advanceTimersByTimeAsync(10_000);

      await request;
      expect(requestSignal?.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});
