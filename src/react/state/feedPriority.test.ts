import { describe, expect, it } from 'vitest';

import type { FeedItem } from '../types';
import type { FeedDecision } from './feedDecisions';
import {
  changeFeedPriority,
  DECISION_HALF_LIFE_MS,
  DECISION_HALF_LIFE_REVIEWS,
  getEffectiveFeedPriorities,
  orderFeedItems,
  parseFeedPriorities,
} from './feedPriority';

describe('feed priority', () => {
  it('halves decision weight after 30 days and returns stale feeds toward neutral', () => {
    const decidedAt = Date.UTC(2026, 0, 1);
    const decisions = [{ itemId: 1, feedId: 1, kept: false, activeMs: 20_000, decidedAt }];

    expect(getEffectiveFeedPriorities({}, decisions, decidedAt)[1]).toBeCloseTo(0.1);
    expect(getEffectiveFeedPriorities({}, decisions, decidedAt + DECISION_HALF_LIFE_MS)[1])
      .toBeCloseTo(0.25 / 4.5);
    expect(getEffectiveFeedPriorities({}, decisions, decidedAt + 20 * DECISION_HALF_LIFE_MS)[1])
      .toBeCloseTo(0, 6);
    expect(getEffectiveFeedPriorities({}, decisions, decidedAt - DECISION_HALF_LIFE_MS)[1])
      .toBeCloseTo(0.1);
  });

  it('responds to changed tastes even when undated history has more views than quick deletes', () => {
    const decisions: FeedDecision[] = Array.from({ length: 110 }, (_, index) => ({
      itemId: index + 1, feedId: 1, kept: false, activeMs: index < 60 ? 20_000 : 0,
    }));

    expect(getEffectiveFeedPriorities({}, decisions)[1]).toBeLessThan(0);
  });

  it('does not decay a source through decisions for other sources', () => {
    const otherFeed = Array.from({ length: DECISION_HALF_LIFE_REVIEWS }, (_, index) => ({
      itemId: index + 2, feedId: 2, kept: false, activeMs: 0,
    }));
    expect(getEffectiveFeedPriorities({}, [
      { itemId: 1, feedId: 1, kept: false, activeMs: 20_000 }, ...otherFeed,
    ])[1]).toBeCloseTo(0.1);
  });

  it('promotes viewed sources and demotes quick deletes more than keeps', () => {
    const priorities = getEffectiveFeedPriorities({}, [
      { itemId: 1, feedId: 1, kept: false, activeMs: 5000, viewedThresholdMs: 5000 },
      { itemId: 2, feedId: 2, kept: true, activeMs: 60_000 },
      { itemId: 3, feedId: 3, kept: false, activeMs: 20_000, viewedThresholdMs: 30_000 },
      { itemId: 4, feedId: 4, kept: false },
    ]);

    expect(priorities[1]).toBeCloseTo(0.1);
    expect(priorities[2]).toBeCloseTo(-0.25 / 4.5);
    expect(priorities[3]).toBeCloseTo(-0.1);
    expect(priorities).not.toHaveProperty('4');
  });

  it('lowers a source on Keep even after many quick deletes', () => {
    const decisions: FeedDecision[] = Array.from({ length: 20 }, (_, index) => ({
      itemId: index + 1, feedId: 1, kept: false, activeMs: 0,
    }));
    const before = getEffectiveFeedPriorities({}, decisions)[1];
    const afterKeep = getEffectiveFeedPriorities({}, [...decisions, { itemId: 21, feedId: 1, kept: true }])[1];
    const afterDelete = getEffectiveFeedPriorities({}, [...decisions, { itemId: 21, feedId: 1, kept: false, activeMs: 0 }])[1];

    expect(afterKeep).toBeLessThan(before);
    expect(afterDelete).toBeLessThan(afterKeep);
    expect(afterDelete).toBeGreaterThan(-0.5);
  });

  it('ranks sources by their net decisions rather than raw view counts', () => {
    const items: FeedItem[] = [
      { id: 30, feedId: 1, link: '', title: 'Frequent source', text: '' },
      { id: 20, feedId: 2, link: '', title: 'Preferred source', text: '' },
      { id: 10, feedId: 3, link: '', title: 'Unknown source', text: '' },
    ];
    const decisions = Array.from({ length: 10 }, (_, index) => ({
      itemId: index + 1, feedId: 1, kept: false, activeMs: index < 3 ? 20_000 : 0,
    }));
    decisions.push({ itemId: 11, feedId: 2, kept: false, activeMs: 20_000 });
    decisions.push({ itemId: 12, feedId: 2, kept: false, activeMs: 20_000 });

    const priorities = getEffectiveFeedPriorities({}, decisions);
    expect(orderFeedItems(items, 'desc', priorities).map(({ feedId }) => feedId)).toEqual([2, 3, 1]);
    expect(getEffectiveFeedPriorities({ 1: 1 }, decisions)[1]).toBeGreaterThan(priorities[2]);
    expect(getEffectiveFeedPriorities({ 1: -1 }, [])).toEqual({ 1: -1 });
  });

  it('orders feeds and their items by feed id priority', () => {
    const items: FeedItem[] = [
      { id: 30, feedId: 2, link: '', title: 'Newest low', text: '' },
      { id: 20, feedId: 1, link: '', title: 'Normal', text: '' },
      { id: 10, feedId: 3, link: '', title: 'Oldest high', text: '' },
    ];
    const priorities = { 2: -1, 3: 1 };

    expect(orderFeedItems(items, 'desc', priorities).map(({ id }) => id)).toEqual([10, 20, 30]);
  });

  it('keeps the selected item order inside equal-priority groups', () => {
    const items: FeedItem[] = [
      { id: 1, feedId: 1, link: '', title: 'One', text: '' },
      { id: 3, feedId: 2, link: '', title: 'Three', text: '' },
      { id: 2, feedId: 1, link: '', title: 'Two', text: '' },
    ];

    expect(orderFeedItems(items, 'asc', {}).map(({ id }) => id)).toEqual([1, 2, 3]);
    expect(orderFeedItems(items, 'desc', {}).map(({ id }) => id)).toEqual([3, 2, 1]);
  });

  it('changes and validates the persisted feed-id map', () => {
    expect(changeFeedPriority({}, 42, 1)).toEqual({ 42: 1 });
    expect(changeFeedPriority({ 42: 1 }, 42, -1)).toEqual({});
    expect(parseFeedPriorities({ 42: -2, nope: 3, 7: 100, 8: 0 })).toEqual({ 42: -2 });
  });

  it.each(['asc', 'desc'] as const)('groups time-sensitive items by source within %s order', (order) => {
    const items = [item(8, 1), item(7, 2), item(6, 3), item(5, 2), item(4, 3), item(3, 1)];
    const boosted = new Set([7, 6, 5, 4]);
    const priorities = { 1: 0.3, 2: -0.3, 3: -0.4 };

    expect(orderFeedItems(items, order, priorities, true, boosted).map(({ id }) => id))
      .toEqual(order === 'desc' ? [7, 5, 6, 4, 8, 3] : [5, 7, 4, 6, 3, 8]);
    expect(orderFeedItems(items, order, { 1: 99, 2: -99, 3: -99 }, true, boosted).slice(0, 4).map(({ id }) => id))
      .toEqual(order === 'desc' ? [7, 5, 6, 4] : [4, 6, 5, 7]);
    expect(orderFeedItems(items, order, {}, false, boosted).map(({ id }) => id))
      .toEqual(order === 'desc' ? [7, 5, 6, 4, 8, 3] : [4, 6, 5, 7, 3, 8]);
  });

  it.each([
    { order: 'asc', interleave: true },
    { order: 'desc', interleave: true },
    { order: 'asc', interleave: false },
    { order: 'desc', interleave: false },
  ] as const)('puts urgent items ahead of 3,000 ordinary items: %o', ({ order, interleave }) => {
    const ordinary = Array.from({ length: 3000 }, (_, index) => item(index + 10, 1));
    const items = [...ordinary, item(3, 1), item(2, 2), item(1, 2)];
    const ordered = orderFeedItems(items, order, { 1: 99.4, 2: -99.4 }, interleave, new Set([1, 2, 3]));

    expect(ordered.slice(0, 3).map(({ id }) => id)).toEqual(order === 'asc' ? [3, 1, 2] : [3, 2, 1]);
    expect(ordered.slice(3).map(({ id }) => id))
      .toEqual(order === 'asc' ? ordinary.map(({ id }) => id) : ordinary.map(({ id }) => id).reverse());
    expect(new Set(ordered.map(({ id }) => id)).size).toBe(items.length);
  });

  it.each(['asc', 'desc'] as const)('interleaves uneven sources without losing %s order within a source', (order) => {
    const items = [item(8, 1), item(7, 1), item(6, 1), item(5, 2), item(4, 2), item(3, 3)];
    const priorities = { 1: 0.3, 2: 0.1, 3: -0.2 };
    const ordered = orderFeedItems(items, order, priorities, true);

    expect(ordered.map(({ feedId }) => feedId)).toEqual([1, 2, 3, 1, 2, 1]);
    expect(ordered.filter(({ feedId }) => feedId === 1).map(({ id }) => id))
      .toEqual(order === 'asc' ? [6, 7, 8] : [8, 7, 6]);
    expect(ordered.filter(({ feedId }) => feedId === 2).map(({ id }) => id))
      .toEqual(order === 'asc' ? [4, 5] : [5, 4]);
    expect(new Set(ordered.map(({ id }) => id)).size).toBe(items.length);
    expect(items.map(({ id }) => id)).toEqual([8, 7, 6, 5, 4, 3]);
  });

  it('keeps all higher manual tiers before lower tiers while interleaving within a tier', () => {
    const items = [item(8, 1), item(7, 1), item(6, 2), item(5, 3), item(4, 3), item(3, 4), item(2, 5)];
    const priorities = { 1: 0.6, 2: 1.4, 3: -0.4, 4: 0.4, 5: -0.6 };

    expect(orderFeedItems(items, 'desc', priorities, true).map(({ id }) => id))
      .toEqual([6, 8, 7, 3, 5, 4, 2]);
  });

  it('uses chronological ties and handles empty or single-source lists', () => {
    expect(orderFeedItems([], 'desc', {}, true)).toEqual([]);
    expect(orderFeedItems([item(1, 1), item(3, 1), item(2, 1)], 'desc', {}, true)
      .map(({ id }) => id)).toEqual([3, 2, 1]);
    const items = [item(4, 1), item(3, 1), item(2, 2), item(1, 2)];
    expect(orderFeedItems(items, 'desc', {}, true).map(({ id }) => id)).toEqual([4, 2, 3, 1]);
    expect(orderFeedItems(items, 'desc', {}, false).map(({ id }) => id)).toEqual([4, 3, 2, 1]);
  });
});

function item(id: number, feedId: number): FeedItem {
  return { id, feedId, link: '', title: `${id}`, text: '' };
}
