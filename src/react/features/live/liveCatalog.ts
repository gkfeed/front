import type { FeedItem } from '../../types';
import { isFeedNoticeLink } from '../../domain/feedItemUrls';
import type { LiveCandidate, LiveCandidateCatalog, LiveEvent, LiveProviderRuntime } from '../../domain/liveEvents';

export function catalogCandidates(
  items: readonly FeedItem[],
  registry: readonly LiveProviderRuntime[],
  startOrder = 0,
): LiveCandidate[] {
  const candidates: LiveCandidate[] = [];
  const seen = new Set<string>();
  items.forEach((item, index) => {
    if (isFeedNoticeLink(item.link)) return;
    for (const adapter of registry) {
      const candidate = adapter.recognize(item, startOrder + index);
      if (!candidate || seen.has(candidate.deduplicationKey)) continue;
      seen.add(candidate.deduplicationKey);
      candidates.push(candidate);
      break;
    }
  });
  return candidates;
}

export function mergeCandidates(
  existing: readonly LiveCandidate[],
  incoming: readonly LiveCandidate[],
): LiveCandidate[] {
  const byKey = new Map(existing.map((candidate) => [candidate.deduplicationKey, candidate]));
  for (const candidate of incoming) {
    if (!byKey.has(candidate.deduplicationKey)) byKey.set(candidate.deduplicationKey, candidate);
  }
  return [...byKey.values()].sort((a, b) => a.feedOrder - b.feedOrder);
}

export function retainCandidatesFromFeeds(
  candidates: readonly LiveCandidate[],
  activeFeedIds: ReadonlySet<number>,
): LiveCandidate[] {
  return candidates.filter((candidate) => activeFeedIds.has(candidate.item.feedId));
}

export function deduplicateLiveEvents(events: readonly LiveEvent[]): LiveEvent[] {
  const seenBroadcasts = new Set<string>();

  return events.filter((event) => {
    if (event.data.kind !== 'twitch') return true;
    const broadcast = normalizeTwitchBroadcastTitle(event.data.title);
    if (!broadcast) return true;
    if (seenBroadcasts.has(broadcast)) return false;
    seenBroadcasts.add(broadcast);
    return true;
  });
}

function normalizeTwitchBroadcastTitle(title: string): string {
  return title
    .replace(/\s+[@!][\p{L}\p{N}_-]+(?:[\s|,;:\p{Extended_Pictographic}\uFE0F]*[@!][\p{L}\p{N}_-]+)*\s*$/gu, '')
    .normalize('NFKC')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase();
}

const RECONCILE_INTERVAL_MS = 24 * 60 * 60_000;

export function needsFullScan(
  previous: LiveCandidateCatalog | undefined,
  providers: readonly LiveProviderRuntime[],
  now: number,
): boolean {
  return !previous?.lastReconciledAt
    || now - previous.lastReconciledAt >= RECONCILE_INTERVAL_MS
    || providers.some((provider) => !previous.providerIds?.includes(provider.id));
}

/** A missing baseline means this scan covers all history, including an empty feed. */
export function reconcileCatalog(
  items: readonly FeedItem[],
  providers: readonly LiveProviderRuntime[],
  activeFeedIds: ReadonlySet<number>,
  baseline: LiveCandidateCatalog | undefined,
  now: number,
): LiveCandidateCatalog {
  const discovered = catalogCandidates(items, providers);
  const candidates = baseline
    ? mergeIncrementalCandidates(discovered, baseline.candidates, getNewItemCount(items, baseline.newestItemId))
    : discovered;
  return {
    candidates: retainCandidatesFromFeeds(candidates, activeFeedIds),
    lastReconciledAt: baseline?.lastReconciledAt ?? now,
    newestItemId: items[0]?.id ?? baseline?.newestItemId ?? null,
    providerIds: providers.map(({ id }) => id),
  };
}

export function scheduleProviderCandidates(
  provider: LiveProviderRuntime,
  candidates: readonly LiveCandidate[],
  events: Record<string, LiveEvent>,
  checked: Map<string, number>,
): LiveCandidate[] {
  if (provider.strategy === 'live-index') return [...candidates];
  const active = candidates.filter((candidate) => events[candidate.key] && !events[candidate.key].ended);
  const activeKeys = new Set(active.map((candidate) => candidate.key));
  const dormant = candidates
    .filter((candidate) => !activeKeys.has(candidate.key))
    .sort((a, b) => (checked.get(a.key) ?? 0) - (checked.get(b.key) ?? 0));
  const batchSize = Math.max(1, Math.ceil(candidates.length / provider.dormantSweepCycles));
  return [...active, ...dormant.slice(0, batchSize)];
}

function mergeIncrementalCandidates(
  recent: readonly LiveCandidate[],
  cached: readonly LiveCandidate[],
  newItemCount: number,
): LiveCandidate[] {
  const recentKeys = new Set(recent.map((candidate) => candidate.deduplicationKey));
  return [
    ...recent,
    ...cached
      .filter((candidate) => !recentKeys.has(candidate.deduplicationKey))
      .map((candidate) => ({ ...candidate, feedOrder: candidate.feedOrder + newItemCount })),
  ];
}

function getNewItemCount(items: readonly { id: number }[], previousNewestItemId: number | null): number {
  if (previousNewestItemId === null) return items.length;
  const previousNewestIndex = items.findIndex((item) => item.id === previousNewestItemId);
  return previousNewestIndex < 0 ? items.length : previousNewestIndex;
}
