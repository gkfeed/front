import { classifyRecommendationEvent, VIEWED_THRESHOLD_MS } from '../../../shared/recommendationScoring';
import type { RecommendationCategory } from '../../../shared/recommendationEvents';

export type FeedDecision = {
  itemId: number;
  feedId: number;
  kept: boolean;
  activeMs?: number;
  viewedThresholdMs?: number;
  decidedAt?: number;
};

export const MAX_FEED_DECISIONS = 5000;

/** Legacy deletions without a viewing time cannot be classified. */
export function getFeedDecisionCategory(
  { kept, activeMs, viewedThresholdMs = VIEWED_THRESHOLD_MS }: FeedDecision,
): RecommendationCategory | null {
  if (kept) return 'keep_for_later';
  return activeMs === undefined ? null : classifyRecommendationEvent({ action: 'delete', activeMs, viewedThresholdMs });
}

export function recordFeedDecision(
  decisions: readonly FeedDecision[],
  decision: FeedDecision,
): readonly FeedDecision[] {
  const previous = decisions.find(({ itemId }) => itemId === decision.itemId);
  // Retrying a failed deletion must not turn a viewed item into a quick delete,
  // but viewing the item before the retry does count.
  const becameViewed = previous !== undefined
    && getFeedDecisionCategory(previous) !== 'delete_after_viewing'
    && getFeedDecisionCategory(decision) === 'delete_after_viewing';
  if (previous?.feedId === decision.feedId && previous.kept === decision.kept && !becameViewed) return decisions;
  return [...decisions.filter(({ itemId }) => itemId !== decision.itemId), decision]
    .slice(-MAX_FEED_DECISIONS);
}

export function parseFeedDecisions(value: unknown): readonly FeedDecision[] {
  if (!Array.isArray(value)) return [];
  const decisions = new Map<number, FeedDecision>();
  for (const entry of value.slice(-MAX_FEED_DECISIONS)) {
    if (!entry || typeof entry !== 'object') continue;
    const { itemId, feedId, kept, decidedAt, activeMs, viewedThresholdMs } = entry;
    if (
      !Number.isSafeInteger(itemId) || itemId <= 0
      || !Number.isSafeInteger(feedId) || feedId <= 0
      || typeof kept !== 'boolean'
    ) continue;
    decisions.delete(itemId);
    const decision: FeedDecision = { itemId, feedId, kept };
    if (Number.isSafeInteger(decidedAt) && decidedAt > 0) decision.decidedAt = decidedAt;
    if (Number.isSafeInteger(activeMs) && activeMs >= 0) decision.activeMs = activeMs;
    if (Number.isSafeInteger(viewedThresholdMs) && viewedThresholdMs > 0) decision.viewedThresholdMs = viewedThresholdMs;
    decisions.set(itemId, decision);
  }
  return [...decisions.values()];
}
