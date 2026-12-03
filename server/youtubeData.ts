import { isRecord } from '../shared/valueGuards.js';

export function parseAssignedJson(html: string, marker: string): unknown {
  const markerIndex = html.indexOf(marker);
  if (markerIndex < 0) return null;
  const start = html.indexOf('{', markerIndex + marker.length);
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < html.length; index += 1) {
    const character = html[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (character === '\\') escaped = true;
      else if (character === '"') inString = false;
      continue;
    }
    if (character === '"') inString = true;
    else if (character === '{') depth += 1;
    else if (character === '}' && --depth === 0) {
      try { return JSON.parse(html.slice(start, index + 1)); } catch { return null; }
    }
  }
  return null;
}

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
