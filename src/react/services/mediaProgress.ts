import { readStoredJson, removeStored, writeStored } from '../platform/storage';

const MINIMUM_RESUME_SECONDS = 5;
const COMPLETION_END_MARGIN_SECONDS = 30;

type MediaProvider = 'youtube' | 'sasflix';

export type MediaProgress = {
  position: number;
  duration: number;
  updatedAt: number;
};

export function readMediaProgress(provider: MediaProvider, mediaId: string): MediaProgress | null {
  const progress = readStoredJson(getProgressStorageKey(provider, mediaId));
  return isProgress(progress) && isResumable(progress.position, progress.duration) ? progress : null;
}

export function writeMediaProgress(
  provider: MediaProvider,
  mediaId: string,
  position: number,
  duration: number,
): void {
  if (!Number.isFinite(position) || !Number.isFinite(duration) || duration <= 0) return;
  const storageKey = getProgressStorageKey(provider, mediaId);
  if (isResumable(position, duration)) {
    writeStored(storageKey, JSON.stringify({ position, duration, updatedAt: Date.now() } satisfies MediaProgress));
  } else {
    removeStored(storageKey);
  }
}

function isResumable(position: number, duration: number): boolean {
  return position >= MINIMUM_RESUME_SECONDS && position < duration - COMPLETION_END_MARGIN_SECONDS;
}

function getProgressStorageKey(provider: MediaProvider, mediaId: string): string {
  return `gkfeed.${provider}-progress.v1.${encodeURIComponent(mediaId)}`;
}

function isProgress(value: unknown): value is MediaProgress {
  if (!value || typeof value !== 'object') return false;
  const { position, duration, updatedAt } = value as Record<string, unknown>;
  return Number.isFinite(position)
    && Number.isFinite(duration)
    && Number(duration) > 0
    && Number.isFinite(updatedAt);
}
