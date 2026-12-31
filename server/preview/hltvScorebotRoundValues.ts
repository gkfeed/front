import type { HltvRoundHalf, HltvRoundOutcome } from '../../shared/previewContracts.js';
import { parseCount } from './hltvScorebotValues.js';

export function parseScorebotRoundHalf(value: unknown): HltvRoundHalf | null {
  const half = parseCount(value);
  return half === 1 || half === 2 ? half : null;
}

function normalize(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase().replace(/[ -]/g, '_') : '';
}

function parseSide(value: string) {
  if (/^(?:cts?|counter_?terrorists?)$/.test(value)) return 'ct';
  if (/^(?:ts?|terrorists?)$/.test(value)) return 't';
  return null;
}

export function parseScorebotRoundTeam(
  value: unknown,
  firstTeamId: number,
  ctTeamId: number,
  terroristTeamId: number,
): 0 | 1 | null {
  const numeric = parseCount(value);
  if (numeric === ctTeamId || numeric === terroristTeamId) return numeric === firstTeamId ? 0 : 1;
  const side = numeric === 0 ? 't' : numeric === 1 ? 'ct' : parseSide(normalize(value));
  if (!side) return null;
  return (side === 'ct' ? ctTeamId : terroristTeamId) === firstTeamId ? 0 : 1;
}

export function parseScorebotRoundOutcome(value: unknown): HltvRoundOutcome {
  const normalized = normalize(value);
  if (/^(?:(?:bomb|target)_?)?defus(?:e|ed)$/.test(normalized)) return 'bomb_defused';
  if (/^(?:target_bombed|(?:bomb_?)?(?:exploded|explosion|detonated|detonation))$/.test(normalized)) return 'bomb_exploded';
  if (/^(?:stopwatch|time|time_?out|time_expired|target_saved)$/.test(normalized)) return 'stopwatch';
  const side = parseSide(normalized.replace(/_?wins?$/, ''));
  return side ? `${side}_win` : 'unknown';
}
