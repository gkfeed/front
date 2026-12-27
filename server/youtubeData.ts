import { isRecord } from '../shared/valueGuards.js';

export { parseAssignedJson } from './assignedJson.js';

export function findAllByKey(value: unknown, key: string): unknown[] {
  const found: unknown[] = [];
  const visit = (candidate: unknown) => {
    if (Array.isArray(candidate)) {
      candidate.forEach(visit);
      return;
    }
    if (!isRecord(candidate)) return;
    for (const [candidateKey, nested] of Object.entries(candidate)) {
      if (candidateKey === key) found.push(nested);
      visit(nested);
    }
  };
  visit(value);
  return found;
}

export function runsText(value: unknown): string {
  if (!isRecord(value)) return '';
  if (typeof value.simpleText === 'string') return value.simpleText.trim();
  if (!Array.isArray(value.runs)) return '';
  return value.runs.map((run) => isRecord(run) && typeof run.text === 'string' ? run.text : '').join('').trim();
}

export function thumbnailUrl(value: unknown): string | null {
  if (!isRecord(value) || !Array.isArray(value.thumbnails)) return null;
  const thumbnail = value.thumbnails.at(-1);
  return isRecord(thumbnail) && typeof thumbnail.url === 'string' ? thumbnail.url : null;
}
