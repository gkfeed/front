import type { FeedItem } from '../types';
import type { RecommendationCategory } from '../../../shared/recommendationEvents';
import { getFeedDecisionCategory, type FeedDecision } from './feedDecisions';

export type FeedPriorities = Readonly<Record<number, number>>;

/** Viewing an item promotes its feed. Keep demotes it, and a quick delete demotes it more. */
const DECISION_VALUES: Record<RecommendationCategory, number> = {
  delete_after_viewing: 1,
  keep_for_later: -0.5,
  delete_immediately: -1,
};
// Scores stay strictly between -0.5 and 0.5.
const MAX_SCORE = 0.5;
// Net decision value at which a score reaches half of its maximum.
const SCORE_HALF_SATURATION = 4;
export const DECISION_HALF_LIFE_MS = 30 * 24 * 60 * 60 * 1000;
export const DECISION_HALF_LIFE_REVIEWS = 50;

export function getFeedPriorities(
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
  const result: Record<number, number> = {};
  for (const [feedId, total] of totals) {
    result[feedId] = MAX_SCORE * total / (Math.abs(total) + SCORE_HALF_SATURATION);
  }
  return result;
}

function getFeedPriority(priorities: FeedPriorities, feedId: number): number {
  return priorities[feedId] ?? 0;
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
    // Treat tiny score differences as ties so timing alone cannot reshuffle cards.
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

  // Only ordinary items alternate between sources.
  const feeds = new Map<number, FeedItem[]>();
  for (const item of ordinary) {
    const queue = feeds.get(item.feedId) ?? [];
    queue.push(item);
    feeds.set(item.feedId, queue);
  }

  const result: FeedItem[] = [...urgent];
  let queues = [...feeds.values()];
  for (let round = 0; queues.length > 0; round += 1) {
    result.push(...queues.map((queue) => queue[round]));
    queues = queues.filter((queue) => queue.length > round + 1);
  }
  return result;
}
