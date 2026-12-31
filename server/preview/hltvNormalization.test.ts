import { describe, expect, it } from 'vitest';

import { isHltvProviderData } from '../../shared/providerData/hltv.js';
import { parseHltvRoundHistory as parseIcons } from './hltvRoundHistoryParser.js';
import { parseHltvScoreboardSnapshot, parseHltvScorebotLog } from './hltvScorebotParser.js';
import { parseHltvRoundHistory } from './hltvScorebotRounds.js';

const board = { mapName: 'de_nuke', ctTeamId: 10, tTeamId: 20, ctTeamScore: 0, tTeamScore: '0' };
const snapshot = (changes: object) => parseHltvScoreboardSnapshot({ ...board, ...changes }, '', '10');
const history = (value: object) => parseHltvRoundHistory(value, 10, 10, 20);
const log = (event: object) => parseHltvScorebotLog({ RoundEnd: event }, 10, 10, 20);

describe('HLTV match data', () => {
  it.each(['', '  ', '0x1', '1e0', false, null])('ignores malformed winner %j in history and log', (winner) => {
    expect(history({ roundHistory: [{ winner }] })).toBeNull();
    expect(log({ winner })).toEqual([]);
  });

  it('resolves blank aliases without losing zero or confusing team IDs and sides', () => {
    expect(log({ winnerSide: ' ', winner: '0', winType: '', reason: 'Target_Bombed' }))
      .toEqual([{ round: 1, teamIndex: 1, outcome: 'bomb_exploded' }]);
    expect(history({ rounds: [{ winner: '', winnerTeam: 0 }, { winner: 'counter-terrorists' }] }))
      .toMatchObject([{ teamIndex: 1 }, { teamIndex: 0 }]);
    expect(log({ winner: '20' })).toMatchObject([{ teamIndex: 1, outcome: 't_win' }]);
    expect(parseHltvScorebotLog({ RoundEnd: { winner: 1 } }, 10, 10, 1))
      .toMatchObject([{ teamIndex: 1, outcome: 't_win' }]);
  });

  it('requires an actual result in native rows and respects a single starting side', () => {
    expect(history({ ctHistory: [{}, { type: ' ' }, { type: 0 }, { type: 'disconnected' }, { type: 'Lost' }] })).toBeNull();
    expect(history({
      startingCt: 20,
      ctHistory: { firstHalf: [{ type: 'CTs_Win', round: 1 }] },
      tHistory: { firstHalf: [{ type: 'Target_Bombed', round: 2 }] },
    })).toMatchObject([{ teamIndex: 1 }, { teamIndex: 0 }]);
    expect(history({ startingT: 10, startingCt: 10, ctHistory: [{ type: 'CTs_Win' }] })).toBeNull();
  });

  it('does not invent a winner when both teams claim a round', () => {
    expect(history({ ctHistory: [{ type: 'CTs_Win' }], tHistory: [{ type: 'Terrorists_Win' }] })).toBeNull();
    expect(history({ tHistory: [{ type: 'Won' }, { type: 'Terrorists_Win' }] }))
      .toMatchObject([{ teamIndex: 1, outcome: 'unknown' }, { teamIndex: 1, outcome: 't_win' }]);
  });

  it('does not match unrelated text as a CT outcome', () => {
    expect(history({ history: [{ winner: 'T', type: 'victory' }] })).toMatchObject([{ outcome: 'unknown' }]);
  });

  it('rejects invalid counts, team identities and blank player stats but keeps zeroes', () => {
    for (const invalid of [-1, 0.5, '0x0', '1e0', Number.MAX_SAFE_INTEGER + 1]) {
      expect(snapshot({ tTeamScore: invalid })).toBeNull();
      expect(snapshot({ tTeamId: invalid })).toBeNull();
    }
    expect(snapshot({ tTeamId: 10 })).toBeNull();
    const player = { nick: 'A', score: '0', deaths: 0, assists: 0, damagePrRound: '0.0' };
    expect(snapshot({ ctTeamScore: ' ', counterTerroristScore: 0, CT: [
      player, { ...player, score: 1.5 }, { ...player, damagePrRound: ' ' },
    ] })).toMatchObject({
      currentMap: { score: ['0', '0'] },
      playerStats: [[{ nickname: 'A', kills: 0, deaths: 0, assists: 0, adr: 0 }], []],
    });
  });

  it('rejects invalid serialized scores and player counts before display', () => {
    const data = {
      provider: 'hltv',
      snapshot: { startsAt: null, status: 'live', teams: null, completedMaps: [], score: ['0', '0'], ...snapshot({}) },
    };
    expect(isHltvProviderData(data)).toBe(true);
    for (const fields of [
      { score: [' ', '0'] },
      { currentMap: { name: 'Nuke', score: ['13', '0x1'] } },
      { playerStats: [[{ nickname: 'A', kills: -1, deaths: 0, adr: 0 }], []] },
    ]) {
      expect(isHltvProviderData({ ...data, snapshot: { ...data.snapshot, ...fields } })).toBe(false);
    }
  });

  it('does not pick an arbitrary winner for conflicting or unrecognized icons', () => {
    const icon = (name: string) => `<img src="/scoreboard/${name}.svg">`;
    expect(parseIcons(icon('ct_win') + icon('t_win'))).toBeNull();
    expect(parseIcons(icon('emptyHistory') + icon('placeholder'))).toBeNull();
  });
});
