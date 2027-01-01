import type { ServerResponse } from 'node:http';

import { isHltvMatchUrl, isOneFootballMatchUrl } from '../../shared/urlRules.js';
import { isTikTokPlaybackPreview, isTikTokCommentsPreview } from '../../shared/tiktokContracts.js';
import { isYoutubeCommentsPreview, isYoutubeTimecodesPreview } from '../../shared/youtubeContracts.js';
import { isArticlePreview } from '../../shared/articleContracts.js';
import { sendJson } from './httpResponse.js';
import type { PreviewUseCases } from '../application/previewContracts.js';
import {
  createDetachedRequestExecutionContext,
  type RequestExecutionContext,
} from '../application/requestExecutionContext.js';
import { getRequiredPreviewUrl } from './previewQuery.js';
import { sendPreviewImage, sendPreviewVideo } from './previewResponse.js';
import {
  bffRequestGate,
  createBffRequestGate,
  type BffRequestGate,
} from './bffRequestGate.js';
import { bffResultCache, type BffCacheLoadOptions, type BffResultCache } from './bffResultCache.js';
import { requireArticleSummaryKey, summarizeArticle } from '../articleSummary.js';
import { suggestFeedType } from '../feedTypeSuggestion.js';
import { isYoutubeChannelResolution } from '../../shared/youtubeChannel.js';

// HLS changes quality by overlapping playlist and byte-range requests. Keep
// these transfers isolated from metadata previews and allow that short burst.
const hlsMediaRequestGate = createBffRequestGate({
  maxActive: 32,
  maxActivePerClient: 8,
  maxQueuedPerClient: 8,
  rateLimit: 600,
});
const ARTICLE_CACHE_TTL_MS = 5 * 60_000;

type JsonPreviewRoute = {
  useCase: 'article' | 'openGraph' | 'liquipediaMatch' | 'tiktokPlayback'
    | 'tiktokComments' | 'youtubeComments' | 'youtubeTimecodes' | 'youtubeChannel';
  ttlMs: number | ((input: string, preview: unknown) => number);
  validate?: (value: unknown) => boolean;
};

const jsonPreviewRoutes = new Map<string, JsonPreviewRoute>([
  ['/bff/article', {
    useCase: 'article',
    ttlMs: ARTICLE_CACHE_TTL_MS,
    validate: isArticlePreview,
  }],
  ['/bff/open-graph', {
    useCase: 'openGraph',
    ttlMs: (input) => isLiveMatchInput(input) ? 0 : 60_000,
  }],
  ['/bff/liquipedia-match', {
    useCase: 'liquipediaMatch',
    ttlMs: 60_000,
  }],
  ['/bff/tiktok-playback', {
    useCase: 'tiktokPlayback',
    ttlMs: 0, // Signed media URLs must not outlive the request.
    validate: isTikTokPlaybackPreview,
  }],
  ['/bff/tiktok-comments', {
    useCase: 'tiktokComments',
    ttlMs: 60_000,
    validate: isTikTokCommentsPreview,
  }],
  ['/bff/youtube-comments', {
    useCase: 'youtubeComments',
    ttlMs: 60_000,
    validate: isYoutubeCommentsPreview,
  }],
  ['/bff/youtube-timecodes', {
    useCase: 'youtubeTimecodes',
    // YouTube may omit chapters that it returns on a later request.
    ttlMs: (_input, preview) => hasTimecodes(preview) ? 5 * 60_000 : 60_000,
    validate: isYoutubeTimecodesPreview,
  }],
  ['/bff/youtube-channel', {
    useCase: 'youtubeChannel',
    ttlMs: 0, // Resolve the current owner when saving; handles can be reassigned.
    validate: isYoutubeChannelResolution,
  }],
]);

export async function routeBffRequest(
  requestUrl: URL,
  response: ServerResponse,
  context: RequestExecutionContext | undefined,
  useCases: PreviewUseCases,
  clientId = 'detached',
  requestGate: BffRequestGate = bffRequestGate,
  resultCache: BffResultCache = bffResultCache,
  requestRange?: string,
): Promise<boolean> {
  const requestContext = context ?? createDetachedRequestExecutionContext();
  const { pathname } = requestUrl;
  function loadCached<T>(
    key: string,
    load: (context: RequestExecutionContext) => Promise<T>,
    options: Omit<BffCacheLoadOptions, 'context'>,
  ) {
    return requestGate.run(clientId, requestContext, () => resultCache.load(key, load, {
      ...options, context: requestContext,
    }));
  }

  if (pathname === '/bff/article-summary') {
    const input = getRequiredPreviewUrl(requestUrl);
    const apiKey = requireArticleSummaryKey();
    const result = await loadCached(`${pathname}:${input}`, async (sharedContext) => {
      const article = await resultCache.load(`/bff/article:${input}`, async (articleContext) => {
        const preview = await useCases.article(input, articleContext);
        if (!isArticlePreview(preview)) throw new Error('Invalid article contract');
        return preview;
      }, { context: sharedContext, ttlMs: ARTICLE_CACHE_TTL_MS });
      return summarizeArticle(article, sharedContext, apiKey);
    }, { ttlMs: 30 * 60_000, timeoutMs: 30_000 });
    sendJson(response, 200, result);
    return true;
  }
  if (pathname === '/bff/feed-type') {
    const input = getRequiredPreviewUrl(requestUrl);
    const title = requestUrl.searchParams.get('title')?.slice(0, 300);
    const result = await loadCached(JSON.stringify([pathname, input, title ?? '']), (sharedContext) => (
      suggestFeedType({ url: input, ...(title ? { title } : {}) }, sharedContext)
    ), { ttlMs: 5 * 60_000 });
    sendJson(response, 200, result);
    return true;
  }
  if (pathname === '/bff/hltv-live') {
    const result = await loadCached(pathname, (sharedContext) => useCases.hltvLiveIndex(sharedContext), { ttlMs: 0 });
    sendJson(response, 200, result);
    return true;
  }
  const jsonRoute = jsonPreviewRoutes.get(pathname);
  if (jsonRoute) {
    const input = getRequiredPreviewUrl(requestUrl);
    const { ttlMs: routeTtlMs } = jsonRoute;
    const ttlMs = typeof routeTtlMs === 'function'
      ? (preview: unknown) => routeTtlMs(input, preview)
      : routeTtlMs;
    const result = await loadCached(`${pathname}:${input}`, async (sharedContext) => {
      const preview = await useCases[jsonRoute.useCase](input, sharedContext);
      if (jsonRoute.validate && !jsonRoute.validate(preview)) throw new Error('Invalid preview contract');
      return preview;
    }, { ttlMs });
    sendJson(response, 200, result);
    return true;
  }

  if (pathname === '/bff/reddit-preview-image') {
    const input = getRequiredPreviewUrl(requestUrl);
    const image = await loadCached(`${pathname}:${input}`, (sharedContext) => (
      useCases.redditPreviewImage(input, sharedContext)
    ), { ttlMs: 5 * 60_000 });
    sendPreviewImage(response, image);
    return true;
  }

  if (pathname === '/bff/tiktok-media' || pathname === '/bff/vk-video' || pathname === '/bff/sasflix-media') {
    const input = getRequiredPreviewUrl(requestUrl);
    await hlsMediaRequestGate.run(clientId, requestContext, async () => {
      // Only the VK source lookup is cached; media bytes are streamed.
      const loadMedia = async () => {
        if (pathname === '/bff/vk-video') {
          const source = await resultCache.load(`${pathname}:${input}`, (sharedContext) => (
            useCases.vkVideoSource(input, sharedContext)
          ), { context: requestContext, ttlMs: 60_000 });
          return useCases.vkVideoStream(source, requestRange, requestContext);
        }
        const useCase = pathname === '/bff/tiktok-media' ? 'tiktokMedia' : 'sasflixMedia';
        return useCases[useCase](input, requestRange, requestContext);
      };
      const media = await loadMedia();
      requestContext.startStreaming?.();
      await sendPreviewVideo(response, media);
    });
    return true;
  }

  return false;
}

function hasTimecodes(preview: unknown): boolean {
  return isYoutubeTimecodesPreview(preview) && preview.timecodes.length > 0;
}

function isLiveMatchInput(input: string): boolean {
  try {
    const url = new URL(input);
    return isHltvMatchUrl(url) || isOneFootballMatchUrl(url);
  } catch {
    return false;
  }
}
