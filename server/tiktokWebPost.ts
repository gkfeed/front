import { isRecord } from '../shared/valueGuards.js';
import type { RequestExecutionContext } from './application/requestExecutionContext.js';
import { readLimitedBody } from './preview/bodyAdapters.js';
import { discardResponseBody, requestPublicHttp } from './publicHttp.js';

export const TIKTOK_DIRECT_USER_AGENT = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';

export function getTikTokPostId(post: URL): string | undefined {
  return post.pathname.match(/\/(?:video|v)\/(\d+)/)?.[1];
}

export function createTikTokWebContext(context?: RequestExecutionContext): RequestExecutionContext {
  const timeoutMs = 2500;
  const timeout = AbortSignal.timeout(timeoutMs);
  const deadline = Math.min(context?.deadline ?? Infinity, Date.now() + timeoutMs);
  return {
    signal: context ? AbortSignal.any([context.signal, timeout]) : timeout,
    deadline,
    remainingMs: (maximum = Infinity) => Math.min(maximum, Math.max(0, deadline - Date.now())),
  };
}

export async function fetchTikTokWebPost(post: URL, context: RequestExecutionContext) {
  const canonical = new URL('https://www.tiktok.com');
  canonical.pathname = post.pathname;
  const response = await requestPublicHttp(canonical, {
    'user-agent': TIKTOK_DIRECT_USER_AGENT, accept: 'text/html',
  }, context);
  if (response.status !== 200) {
    discardResponseBody(response.body);
    return null;
  }
  const html = await readLimitedBody(response, { maxBytes: 2_000_000, context });
  const script = html.match(/<script\b[^>]*\bid=["']__UNIVERSAL_DATA_FOR_REHYDRATION__["'][^>]*>([\s\S]*?)<\/script>/i)?.[1];
  if (!script) return null;
  let root: unknown;
  try { root = JSON.parse(script); } catch { return null; }
  if (!isRecord(root) || !isRecord(root.__DEFAULT_SCOPE__)) return null;
  const data = root.__DEFAULT_SCOPE__['webapp.video-detail'];
  return isRecord(data) ? { data, cookies: response.headers['set-cookie'] } : null;
}

export function readTikTokPostItem(details: Record<string, unknown>, post: URL): Record<string, unknown> | null {
  if (!isRecord(details.itemInfo) || !isRecord(details.itemInfo.itemStruct)) return null;
  const item = details.itemInfo.itemStruct;
  return item.id === getTikTokPostId(post) ? item : null;
}
