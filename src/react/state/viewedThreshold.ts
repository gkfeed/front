import { VIEWED_THRESHOLD_MS } from '../../../shared/recommendationScoring';

export const VIEWED_THRESHOLD_KEY = 'gkfeed.viewedThresholdSeconds.v1';
let unsavedSeconds: number | undefined;

export function readViewedSeconds(): number {
  if (unsavedSeconds !== undefined) return unsavedSeconds;
  try {
    const seconds = Number(localStorage.getItem(VIEWED_THRESHOLD_KEY));
    if (Number.isSafeInteger(seconds * 1000) && Number.isInteger(seconds) && seconds > 0) return seconds;
  } catch { /* Storage may be disabled. */ }
  return VIEWED_THRESHOLD_MS / 1000;
}

export function saveViewedSeconds(seconds: number) {
  try {
    localStorage.setItem(VIEWED_THRESHOLD_KEY, String(seconds));
    unsavedSeconds = undefined;
  } catch {
    unsavedSeconds = seconds;
  }
}
