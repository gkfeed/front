import type { RequestExecutionContext } from './application/requestExecutionContext.js';
import { PreviewError } from './preview/errors.js';
import { isRecord } from '../shared/valueGuards.js';
import type { YoutubeTimecode, YoutubeTimecodesPreview } from '../shared/youtubeContracts.js';
import { findAllByKey, parseAssignedJson, runsText, thumbnailUrl } from './youtubeData.js';
import { REMOTE_REQUEST_TIMEOUT_MS } from './timeouts.js';
import { fetchYoutubeWatchPage, getYoutubeWatchUrl } from './youtubeWatchPage.js';

const TIMECODE_LIMIT = 200;
const MAX_ATTEMPTS = 4;

export async function fetchYoutubeTimecodes(
  input: string,
  context?: RequestExecutionContext,
): Promise<YoutubeTimecodesPreview> {
  const watchUrl = getYoutubeWatchUrl(input);

  try {
    let timecodes = await loadTimecodes(watchUrl, context);
    // YouTube shows generated chapters to only some anonymous visitors. Each
    // request without cookies counts as a new visitor, so ask again.
    for (let attempt = 1; attempt < MAX_ATTEMPTS && timecodes.length === 0 && hasTimeForRetry(context); attempt += 1) {
      try {
        timecodes = await loadTimecodes(watchUrl, context);
      } catch {
        break; // The first page loaded, so keep its empty result.
      }
    }
    return { timecodes };
  } catch (error) {
    if (error instanceof PreviewError) throw error;
    throw new PreviewError('YouTube timecodes could not be fetched', 'timecodes_fetch_failed');
  }
}

async function loadTimecodes(watchUrl: URL, context?: RequestExecutionContext): Promise<YoutubeTimecode[]> {
  const html = await fetchYoutubeWatchPage(watchUrl, context);
  const playerResponse = parseAssignedJson(html, 'ytInitialPlayerResponse');
  const initialData = parseAssignedJson(html, 'ytInitialData');
  return parseYoutubeTimecodes([playerResponse, initialData]);
}

/** A retry must be able to time out before the whole request does. */
function hasTimeForRetry(context?: RequestExecutionContext): boolean {
  return !context || (!context.signal.aborted && context.remainingMs() > REMOTE_REQUEST_TIMEOUT_MS);
}

export function parseYoutubeTimecodes(value: unknown): YoutubeTimecode[] {
  const chapters = findAllByKey(value, 'chapterRenderer').flatMap((candidate) => {
    if (!isRecord(candidate)) return [];
    const title = runsText(candidate.title);
    const milliseconds = parseChapterMillis(candidate.timeRangeStartMillis);
    if (!title || milliseconds === null) return [];
    return [{
      title,
      seconds: Math.floor(milliseconds / 1000),
      thumbnailUrl: chapterThumbnailUrl(candidate.thumbnail),
    }];
  });
  const markers = findAllByKey(value, 'macroMarkersListItemRenderer').flatMap((candidate) => {
    if (!isRecord(candidate)) return [];
    const title = runsText(candidate.title);
    const seconds = parseDisplayedTime(runsText(candidate.timeDescription));
    return title && seconds !== null ? [{
      title,
      seconds,
      thumbnailUrl: chapterThumbnailUrl(candidate.thumbnail),
    }] : [];
  });
  const unique = new Map<number, YoutubeTimecode>();
  [...chapters, ...markers].forEach((timecode) => {
    const existing = unique.get(timecode.seconds);
    if (!existing) unique.set(timecode.seconds, timecode);
    else if (!existing.thumbnailUrl && timecode.thumbnailUrl) {
      unique.set(timecode.seconds, { ...existing, thumbnailUrl: timecode.thumbnailUrl });
    }
  });
  return [...unique.values()]
    .sort((first, second) => first.seconds - second.seconds)
    .slice(0, TIMECODE_LIMIT);
}

function parseChapterMillis(value: unknown): number | null {
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) value = Number(value);
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function chapterThumbnailUrl(value: unknown): string | null {
  const url = thumbnailUrl(value);
  return url?.startsWith('//') ? `https:${url}` : url;
}

function parseDisplayedTime(value: string): number | null {
  if (!/^\d+(?::\d{1,2}){1,2}$/.test(value)) return null;
  const parts = value.split(':').map(Number);
  if (parts.some((part) => !Number.isInteger(part)) || parts.slice(1).some((part) => part >= 60)) return null;
  return parts.reduce((total, part) => total * 60 + part, 0);
}
