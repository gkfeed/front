import type { FeedItem } from '../types';
import type { RecommendationCategory } from '../../../shared/recommendationEvents';
import { getFeedDecisionCategory, type FeedDecision } from './feedDecisions';

export type FeedPriorities = Readonly<Record<number, number>>;

export const FEED_PRIORITIES_STORAGE_KEY = 'gkfeed.feedPriorities.v1';

/** Viewing an item promotes its feed. Keep demotes it, and a quick delete demotes it more. */
const DECISION_VALUES: Record<RecommendationCategory, number> = {
  delete_after_viewing: 1,
  keep_for_later: -0.5,
  delete_immediately: -1,
};
// Automatic scores stay strictly between -0.5 and 0.5, inside their manual tier.
const MAX_AUTOMATIC_SCORE = 0.5;
// Net decision value at which a score reaches half of its maximum.
const SCORE_HALF_SATURATION = 4;
export const DECISION_HALF_LIFE_MS = 30 * 24 * 60 * 60 * 1000;
export const DECISION_HALF_LIFE_REVIEWS = 50;

export function getEffectiveFeedPriorities(
  priorities: FeedPriorities,
  decisions: readonly FeedDecision[],
  now = Date.now(),
): FeedPriorities {
  const totals = new Map<number, number>();
  const newerReviews = new Map<number, number>();
  for (let index = decisions.length - 1; index >= 0; index -= 1) {
    const decision = decisions[index];
    const category = getFeedDecisionCategory(decision);
    if (category === null) continue;
    const newerCount = newerReviews.get(decision.feedId) ?? 0;
    // Undated legacy history still fades as new decisions arrive for this feed.
    const age = decision.decidedAt === undefined ? 0 : Math.max(0, now - decision.decidedAt);
    const weight = 2 ** (-age / DECISION_HALF_LIFE_MS - newerCount / DECISION_HALF_LIFE_REVIEWS);
    totals.set(decision.feedId, (totals.get(decision.feedId) ?? 0) + DECISION_VALUES[category] * weight);
    newerReviews.set(decision.feedId, newerCount + 1);
  }
  const result = { ...priorities };
  for (const [feedId, total] of totals) {
    result[feedId] = getFeedPriority(priorities, feedId)
      + MAX_AUTOMATIC_SCORE * total / (Math.abs(total) + SCORE_HALF_SATURATION);
  }
  return result;
}

export const MIN_FEED_PRIORITY = -99;
export const MAX_FEED_PRIORITY = 99;

export function getFeedPriority(priorities: FeedPriorities, feedId: number): number {
  return priorities[feedId] ?? 0;
}

export function changeFeedPriority(
  priorities: FeedPriorities,
  feedId: number,
  delta: -1 | 1,
): FeedPriorities {
  const nextPriority = Math.max(
    MIN_FEED_PRIORITY,
    Math.min(MAX_FEED_PRIORITY, getFeedPriority(priorities, feedId) + delta),
  );
  const nextPriorities = { ...priorities };

  if (nextPriority === 0) delete nextPriorities[feedId];
  else nextPriorities[feedId] = nextPriority;

  return nextPriorities;
}

export function orderFeedItems(
  items: readonly FeedItem[],
  itemOrder: 'asc' | 'desc',
  priorities: FeedPriorities,
  interleaveFeeds = false,
  priorityItemIds: ReadonlySet<number> = new Set(),
): FeedItem[] {
  const ordered = [...items].sort((left, right) => {
    // Time-sensitive items precede ordinary items regardless of source weights.
    const urgencyDifference = Number(priorityItemIds.has(right.id)) - Number(priorityItemIds.has(left.id));
    if (urgencyDifference !== 0) return urgencyDifference;
    const leftPriority = getFeedPriority(priorities, left.feedId);
    const rightPriority = getFeedPriority(priorities, right.feedId);
    const manualDifference = Math.round(rightPriority) - Math.round(leftPriority);
    if (manualDifference !== 0) return manualDifference;
    // Treat tiny automatic score differences as ties so timing alone cannot reshuffle cards.
    const priorityDifference = Math.round(rightPriority * 1000) - Math.round(leftPriority * 1000);
    if (priorityDifference !== 0) return priorityDifference;
    if (left.id === right.id) return 0;
    return itemOrder === 'asc'
      ? (left.id < right.id ? -1 : 1)
      : (left.id > right.id ? -1 : 1);
  });
  // Review a source's time-sensitive items together, even with automatic
  // prioritization disabled. Ordinary posts from that source stay in their queue.
  const urgentFeeds = new Map<number, FeedItem[]>();
  const ordinary: FeedItem[] = [];
  for (const item of ordered) {
    if (!priorityItemIds.has(item.id)) {
      ordinary.push(item);
      continue;
    }
    const queue = urgentFeeds.get(item.feedId) ?? [];
    queue.push(item);
    urgentFeeds.set(item.feedId, queue);
  }
  const urgent = [...urgentFeeds.values()].flat();
  if (!interleaveFeeds) return [...urgent, ...ordinary];

  // The automatic adjustment is strictly between -0.5 and 0.5, so rounding
  // recovers the manual tier. Only ordinary items alternate between sources.
  const tiers = new Map<string, Map<number, FeedItem[]>>();
  for (const item of ordinary) {
    const tier = `${Math.round(getFeedPriority(priorities, item.feedId))}`;
    const feeds = tiers.get(tier) ?? new Map<number, FeedItem[]>();
    const queue = feeds.get(item.feedId) ?? [];
    queue.push(item);
    feeds.set(item.feedId, queue);
    tiers.set(tier, feeds);
  }

  const result: FeedItem[] = [...urgent];
  for (const feeds of tiers.values()) {
    let queues = [...feeds.values()];
    let round = 0;
    while (queues.length > 0) {
      const remaining: FeedItem[][] = [];
      for (const queue of queues) {
        result.push(queue[round]);
        if (queue.length > round + 1) remaining.push(queue);
      }
      queues = remaining;
      round += 1;
    }
  }
  return result;
}

export function parseFeedPriorities(value: unknown): FeedPriorities {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};

  const priorities: Record<number, number> = {};
  for (const [rawFeedId, priority] of Object.entries(value)) {
    const feedId = Number(rawFeedId);
    if (
      Number.isSafeInteger(feedId)
      && feedId > 0
      && typeof priority === 'number'
      && Number.isSafeInteger(priority)
      && priority >= MIN_FEED_PRIORITY
      && priority <= MAX_FEED_PRIORITY
      && priority !== 0
    ) priorities[feedId] = priority;
  }
  return priorities;
}
