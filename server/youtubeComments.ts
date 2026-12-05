import type { RequestExecutionContext } from './application/requestExecutionContext.js';
import { PreviewError } from './preview/errors.js';
import { findAllByKey, parseAssignedJson, runsText, thumbnailUrl } from './youtubeData.js';
import { fetchYoutubeJson, fetchYoutubeWatchPage, getYoutubeWatchUrl } from './youtubeWatchPage.js';
import { isRecord } from '../shared/valueGuards.js';
import type { YoutubeComment, YoutubeCommentsPreview } from '../shared/youtubeContracts.js';

const COMMENT_LIMIT = 20;

export async function fetchYoutubeComments(
  input: string,
  context?: RequestExecutionContext,
): Promise<YoutubeCommentsPreview> {
  const watchUrl = getYoutubeWatchUrl(input);

  try {
    const html = await fetchYoutubeWatchPage(watchUrl, context);
    const initialData = parseAssignedJson(html, 'ytInitialData');
    const config = parseYoutubeConfig(html);
    const continuation = findContinuation(initialData);
    if (!continuation || !config.apiKey || !config.context) return { comments: [] };

    const nextUrl = new URL('https://www.youtube.com/youtubei/v1/next');
    nextUrl.searchParams.set('key', config.apiKey);
    const body = await fetchYoutubeJson(nextUrl, {
      context: config.context,
      continuation,
    }, context);
    return { comments: parseYoutubeComments(body) };
  } catch (error) {
    if (error instanceof PreviewError) throw error;
    throw new PreviewError('YouTube comments could not be fetched', 'comments_fetch_failed');
  }
}

export function parseYoutubeComments(value: unknown): YoutubeComment[] {
  const entities = findAllByKey(value, 'commentEntityPayload');
  if (entities.length > 0) {
    return entities.slice(0, COMMENT_LIMIT).flatMap((entity) => {
      if (!isRecord(entity) || !isRecord(entity.properties) || !isRecord(entity.author)) return [];
      const content = isRecord(entity.properties.content) ? entity.properties.content.content : null;
      const id = stringValue(entity.properties.commentId);
      const text = stringValue(content);
      const author = stringValue(entity.author.displayName);
      if (!id || !text || !author) return [];
      const toolbar = isRecord(entity.toolbar) ? entity.toolbar : {};
      return [{
        id,
        text,
        author,
        avatarUrl: stringValue(entity.author.avatarThumbnailUrl) || null,
        publishedTime: stringValue(entity.properties.publishedTime) || null,
        likeCount: stringValue(toolbar.likeCountNotliked) || null,
      }];
    });
  }

  const renderers = findAllByKey(value, 'commentRenderer');
  return renderers.slice(0, COMMENT_LIMIT).flatMap((renderer) => {
    if (!isRecord(renderer)) return [];
    const id = stringValue(renderer.commentId);
    const text = runsText(renderer.contentText);
    const author = runsText(renderer.authorText);
    if (!id || !text || !author) return [];
    return [{
      id,
      text,
      author,
      avatarUrl: thumbnailUrl(renderer.authorThumbnail),
      publishedTime: runsText(renderer.publishedTimeText) || null,
      likeCount: runsText(renderer.voteCount) || null,
    }];
  });
}

function parseYoutubeConfig(html: string): { apiKey: string | null; context: unknown | null } {
  let offset = 0;
  let apiKey: string | null = null;
  let context: unknown | null = null;
  while (offset < html.length && (!apiKey || !context)) {
    const markerIndex = html.indexOf('ytcfg.set(', offset);
    if (markerIndex < 0) break;
    const config = parseAssignedJson(html.slice(markerIndex), 'ytcfg.set(');
    if (isRecord(config)) {
      apiKey ||= stringValue(config.INNERTUBE_API_KEY) || null;
      context ||= isRecord(config.INNERTUBE_CONTEXT) ? config.INNERTUBE_CONTEXT : null;
    }
    offset = markerIndex + 'ytcfg.set('.length;
  }
  return { apiKey, context };
}

function findContinuation(value: unknown): string | null {
  const commentSections = findAllByKey(value, 'itemSectionRenderer').filter((section) => (
    isRecord(section) && section.sectionIdentifier === 'comment-item-section'
  ));
  for (const continuation of findAllByKey(commentSections, 'continuationCommand')) {
    if (isRecord(continuation) && typeof continuation.token === 'string') return continuation.token;
  }
  return null;
}

function stringValue(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}
