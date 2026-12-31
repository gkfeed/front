import type { HltvRoundHalf, HltvRoundPreview } from '../../shared/previewContracts.js';
import { isRecord } from '../../shared/valueGuards.js';
import {
  parseScorebotRoundHalf,
  parseScorebotRoundOutcome,
  parseScorebotRoundTeam,
} from './hltvScorebotRoundValues.js';
import { firstDefined, parseCount } from './hltvScorebotValues.js';

type Team = 0 | 1;

export function parseHltvRoundHistory(
  value: unknown,
  firstTeamId: number,
  ctTeamId: number,
  terroristTeamId: number,
): HltvRoundPreview[] | null {
  if (!isRecord(value)) return null;
  const rawHistory = [value.roundHistory, value.rounds, value.history].find(Array.isArray);
  if (rawHistory) {
    const rounds = rawHistory.flatMap((entry, index) => {
      if (!isRecord(entry)) return [];
      const winner = firstDefined(entry.winner, entry.winnerTeam, entry.team, entry.winningTeam, entry.winnerSide);
      const team = parseScorebotRoundTeam(winner, firstTeamId, ctTeamId, terroristTeamId);
      return team === null ? [] : parseRound(entry, index, team, parseScorebotRoundHalf(entry.half));
    });
    return unambiguousRounds(rounds);
  }

  // Starting sides are team IDs or positions in the match, not CT/T codes.
  function startingTeam(reference: unknown): Team | null {
    const id = parseCount(reference);
    if (id === firstTeamId) return 0;
    if (id === ctTeamId || id === terroristTeamId) return 1;
    return id === 0 || id === 1 ? id : null;
  }
  const ct = startingTeam(value.startingCt);
  const t = startingTeam(value.startingT);
  if (ct !== null && ct === t) return null;
  const firstCt = ct ?? (t !== null ? opposite(t) : firstTeamId === ctTeamId ? 0 : 1);
  const rounds = [
    ...parseSideHistory(value.ctMatchHistory ?? value.ctHistory ?? value.counterTerroristHistory, firstCt),
    ...parseSideHistory(value.terroristMatchHistory ?? value.tHistory ?? value.terroristHistory, opposite(firstCt)),
  ];
  return unambiguousRounds(rounds);
}

function unambiguousRounds(rounds: HltvRoundPreview[]): HltvRoundPreview[] | null {
  const unique = new Map<number, HltvRoundPreview | null>();
  for (const result of rounds) {
    const previous = unique.get(result.round);
    if (previous === undefined) unique.set(result.round, result);
    else if (previous && previous.teamIndex !== result.teamIndex) unique.set(result.round, null);
  }
  const history = [...unique.values()].filter((round) => round !== null);
  return history.length ? history.sort((a, b) => a.round - b.round) : null;
}

function opposite(team: Team): Team {
  return team === 0 ? 1 : 0;
}

function parseSideHistory(value: unknown, team: Team): HltvRoundPreview[] {
  function rows(entries: unknown[], half: HltvRoundHalf | null, offset = 0) {
    return entries.flatMap((entry, index) => isRecord(entry)
      ? parseRound(entry, offset + index, half === 2 ? opposite(team) : team, half, true)
      : []);
  }

  if (!isRecord(value) || !('firstHalf' in value || 'secondHalf' in value)) {
    return rows(getHistoryEntries(value), null);
  }
  const first = getHistoryEntries(value.firstHalf);
  return [...rows(first, 1), ...rows(getHistoryEntries(value.secondHalf), 2, first.length)];
}

function getHistoryEntries(value: unknown): unknown[] {
  if (Array.isArray(value)) return value.flatMap(getHistoryEntries);
  if (!isRecord(value)) return [];
  return 'firstHalf' in value || 'secondHalf' in value
    ? [value.firstHalf, value.secondHalf].flatMap(getHistoryEntries)
    : [value];
}

function parseRound(
  entry: Record<string, unknown>,
  index: number,
  teamIndex: Team,
  half: HltvRoundHalf | null,
  requiresOutcome = false,
): HltvRoundPreview[] {
  const round = parseCount(firstDefined(entry.round, entry.roundNumber, entry.roundOrdinal, index + 1));
  if (!round) return [];
  const result = firstDefined(entry.outcome, entry.winType, entry.type, entry.reason);
  const outcome = parseScorebotRoundOutcome(result);
  if (requiresOutcome && outcome === 'unknown'
    && !(typeof result === 'string' && /^(?:win|won)$/i.test(result.trim()))) return [];
  return [{ round, teamIndex, outcome, ...(half ? { half } : {}) }];
}
