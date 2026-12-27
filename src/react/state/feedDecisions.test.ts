import { describe, expect, it } from 'vitest';

import {
  MAX_FEED_DECISIONS,
  parseFeedDecisions,
  recordFeedDecision,
  type FeedDecision,
} from './feedDecisions';

const kept: FeedDecision = { itemId: 1, feedId: 2, kept: true };
const deleted: FeedDecision = { itemId: 2, feedId: 3, kept: false };

function createDecisions(count: number): FeedDecision[] {
  return Array.from({ length: count }, (_, index) => ({ ...kept, itemId: index + 1 }));
}

describe('recordFeedDecision', () => {
  it('preserves the array when the decision has not changed', () => {
    const decisions = [kept, deleted];

    expect(recordFeedDecision(decisions, { ...kept })).toBe(decisions);
  });

  it.each([
    { ...kept, kept: false },
    { ...kept, feedId: 4 },
  ])('replaces a changed decision and moves it to the end', (decision) => {
    const decisions = [kept, deleted];

    expect(recordFeedDecision(decisions, decision)).toEqual([deleted, decision]);
    expect(decisions).toEqual([kept, deleted]);
  });

  it('drops the oldest decision when the history is full', () => {
    const decisions = createDecisions(MAX_FEED_DECISIONS);
    const decision = { ...kept, itemId: MAX_FEED_DECISIONS + 1 };

    expect(recordFeedDecision(decisions, decision)).toEqual([...decisions.slice(1), decision]);
    expect(decisions).toHaveLength(MAX_FEED_DECISIONS);
  });

  it('preserves the original timestamp for repeated decisions and dates changed decisions', () => {
    const first = { ...kept, decidedAt: 1000 };
    const decisions = [first];
    expect(recordFeedDecision(decisions, { ...first, decidedAt: 2000 })).toBe(decisions);
    const changed = { ...first, kept: false, decidedAt: 2000 };
    expect(recordFeedDecision(decisions, changed)).toEqual([changed]);
  });

  it('upgrades a retried quick delete to viewed but never downgrades a viewed one', () => {
    const quick = { ...deleted, activeMs: 100, viewedThresholdMs: 5000 };
    const viewed = { ...quick, activeMs: 5000 };
    expect(recordFeedDecision([quick], viewed)).toEqual([viewed]);
    const decisions = [viewed];
    expect(recordFeedDecision(decisions, quick)).toBe(decisions);
  });
});

describe('parseFeedDecisions', () => {
  it.each([null, undefined, false, 1, '[]', {}])('rejects non-array input %j', (value) => {
    expect(parseFeedDecisions(value)).toEqual([]);
  });

  it('discards malformed entries and strips unknown fields', () => {
    const invalidIds = [undefined, null, '1', 0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1];
    const entries = [
      null, false, 1, 'decision', [], {},
      ...invalidIds.map((itemId) => ({ ...kept, itemId })),
      ...invalidIds.map((feedId) => ({ ...kept, feedId })),
      ...[undefined, null, 'true', 0, 1].map((value) => ({ ...kept, kept: value })),
      { ...kept, extra: 'ignored' },
      deleted,
    ];

    expect(parseFeedDecisions(entries)).toEqual([kept, deleted]);
  });

  it('keeps only the latest decision for each item in recency order', () => {
    const replacement = { ...kept, feedId: 4, kept: false };

    expect(parseFeedDecisions([kept, deleted, replacement])).toEqual([deleted, replacement]);
  });

  it('reads only the most recent history window', () => {
    const decisions = createDecisions(MAX_FEED_DECISIONS + 2);

    expect(parseFeedDecisions(decisions)).toEqual(decisions.slice(2));
  });

  it('preserves visible time while accepting legacy decisions without it', () => {
    expect(parseFeedDecisions([{ ...kept, activeMs: 10000 }, deleted]))
      .toEqual([{ ...kept, activeMs: 10000 }, deleted]);
    expect(parseFeedDecisions([{ ...kept, activeMs: 0 }])).toEqual([{ ...kept, activeMs: 0 }]);
    for (const activeMs of [null, '10000', -1, 1.5, NaN, Infinity]) {
      expect(parseFeedDecisions([{ ...kept, activeMs }])).toEqual([kept]);
    }
  });

  it('preserves a valid viewing threshold and drops malformed ones', () => {
    expect(parseFeedDecisions([{ ...kept, viewedThresholdMs: 5000 }])).toEqual([{ ...kept, viewedThresholdMs: 5000 }]);
    for (const viewedThresholdMs of [null, '5000', 0, -1, 1.5]) {
      expect(parseFeedDecisions([{ ...kept, viewedThresholdMs }])).toEqual([kept]);
    }
  });

  it('keeps valid timestamps, accepts legacy decisions, and ignores malformed timestamps', () => {
    expect(parseFeedDecisions([{ ...kept, decidedAt: 1000 }, deleted]))
      .toEqual([{ ...kept, decidedAt: 1000 }, deleted]);
    for (const decidedAt of [null, '1000', 0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      expect(parseFeedDecisions([{ ...kept, decidedAt }])).toEqual([kept]);
    }
  });
});
