import { describe, expect, it } from 'vitest';

import { buildHltvRoundHistoryModel } from './hltvRoundHistoryModel';
import {
  formatHltvCountdown,
  getHltvMapScoreClass,
  isCompletedHltvMapScore,
} from './hltvPresentation';

describe('HLTV presentation helpers', () => {
  it('does not allocate display slots for implausible scores or round ordinals', () => {
    const history = [{ round: 1, teamIndex: 0, outcome: 'ct_win' }] as const;
    expect(buildHltvRoundHistoryModel([...history], 100_000)).toBeNull();
    expect(buildHltvRoundHistoryModel([{ ...history[0], round: 100_000 }])).toBeNull();
  });

  it('formats countdowns with days when needed', () => {
    expect(formatHltvCountdown(90_001)).toBe('00:01:31');
    expect(formatHltvCountdown(86_400_000 + 3_661_000)).toBe('1d 01:01:01');
  });

  it('recognizes completed map scores and marks the winner', () => {
    expect(isCompletedHltvMapScore(['13', '7'])).toBe(true);
    expect(getHltvMapScoreClass(['13', ' '], 0, null)).toBeUndefined();
    expect(isCompletedHltvMapScore(['12', '10'])).toBe(false);
    expect(getHltvMapScoreClass(['13', '7'], 0, null)).toContain('winner');
    expect(getHltvMapScoreClass(['13', '7'], 1, null)).toContain('loser');
  });
});
