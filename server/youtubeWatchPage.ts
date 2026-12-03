import type { RequestExecutionContext } from './application/requestExecutionContext.js';
import { PreviewError } from './preview/errors.js';
import { REMOTE_REQUEST_TIMEOUT_MS } from './timeouts.js';

const YOUTUBE_USER_AGENT = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';

export function getYoutubeWatchUrl(input: string): URL {
  const url = new URL('https://www.youtube.com/watch');
  url.searchParams.set('v', parseYoutubeVideoId(input));
  url.searchParams.set('hl', 'en');
  return url;
}

function parseYoutubeVideoId(input: string): string {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new PreviewError('Invalid YouTube video URL', 'invalid_youtube_url');
  }
  const hostname = url.hostname.replace(/^www\./, '').toLowerCase();
  const videoId = hostname === 'youtu.be'
    ? url.pathname.split('/').filter(Boolean)[0]
    : ['youtube.com', 'm.youtube.com'].includes(hostname)
      ? url.pathname === '/watch'
        ? url.searchParams.get('v')
        : url.pathname.match(/^\/(?:shorts|embed)\/([\w-]+)/)?.[1]
      : null;
  if (!videoId || !/^[\w-]{6,}$/.test(videoId)) {
    throw new PreviewError('Invalid YouTube video URL', 'invalid_youtube_url');
  }
  return videoId;
}

export async function fetchYoutubeWatchPage(url: URL, context?: RequestExecutionContext): Promise<string> {
  const response = await fetch(url, requestInit(context));
  if (!response.ok) throw new Error(`YouTube returned ${response.status}`);
  return response.text();
}

export async function fetchYoutubeJson(url: URL, body: unknown, context?: RequestExecutionContext): Promise<unknown> {
  const response = await fetch(url, {
    ...requestInit(context),
    method: 'POST',
    headers: { ...requestHeaders(), 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`YouTube returned ${response.status}`);
  return response.json();
}

function requestInit(context?: RequestExecutionContext): RequestInit {
  const timeout = AbortSignal.timeout(context?.remainingMs(REMOTE_REQUEST_TIMEOUT_MS) ?? REMOTE_REQUEST_TIMEOUT_MS);
  return { headers: requestHeaders(), signal: context ? AbortSignal.any([context.signal, timeout]) : timeout };
}

function requestHeaders(): Record<string, string> {
  return { 'accept-language': 'en-US,en;q=0.9', 'user-agent': YOUTUBE_USER_AGENT };
}
