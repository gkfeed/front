import { VIEWED_THRESHOLD_MS } from '../../../shared/recommendationScoring';
import { readStored, writeStored } from '../platform/storage';

export const VIEWED_THRESHOLD_KEY = 'gkfeed.viewedThresholdSeconds.v1';
let unsavedSeconds: number | undefined;

export function readViewedSeconds(): number {
  if (unsavedSeconds !== undefined) return unsavedSeconds;
  const seconds = Number(readStored(VIEWED_THRESHOLD_KEY));
  const isValid = Number.isSafeInteger(seconds * 1000) && Number.isInteger(seconds) && seconds > 0;
  return isValid ? seconds : VIEWED_THRESHOLD_MS / 1000;
}

export function saveViewedSeconds(seconds: number) {
  unsavedSeconds = writeStored(VIEWED_THRESHOLD_KEY, String(seconds)) ? undefined : seconds;
}
