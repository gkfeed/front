import type { ReactNode } from 'react';
import type { TFunction } from 'i18next';

import { isHltvMatchUrl, isOneFootballMatchUrl } from '../../../../shared/urlRules';
import { getOneFootballSnapshot } from '../../../../shared/providerData/oneFootball';
import { OneFootballMatch } from '../previews/OneFootballMatch';
import { HltvMatchup } from '../previews/HltvMatch';
import { TwitchPreview } from '../previews/TwitchPreview';
import { TwitchTitle } from '../TwitchTitle';
import { getFeedItemPreview } from '../../domain/feedItemLocalPreview';
import { parseUrl } from '../../domain/feedItemUrls';
import { getTwitchChannel, getTwitchStreamTitle } from '../../domain/twitchPreview';
import { getHltvLiveIndex } from '../../services/hltvLive';
import { getOpenGraphPreview } from '../../services/openGraph';
import { probeTwitchStreamLive } from '../../services/twitchLiveProbe';
import type { FeedItem } from '../../types';
import type {
  LiveCandidate,
  LiveCheckUpdate,
  LiveCategory,
  LiveEvent,
  LiveProviderRuntime,
} from '../../domain/liveEvents';
import { feedPluginCatalog, type FeedPluginId } from '../../domain/feedItemProviderPresentation';

export type { LiveCandidate, LiveEvent, LiveEventData } from '../../domain/liveEvents';
export { catalogCandidates, mergeCandidates } from '../../features/live/liveCatalog';

export type LiveProviderAdapter = LiveProviderRuntime & {
  render: (props: {
    event: LiveEvent;
    t: TFunction;
    onPlaybackChange: (isOpen: boolean) => void;
  }) => ReactNode;
};

const STREAMS: LiveCategory = { id: 'streams', titleKey: 'live.streams', order: 10, layout: 'grid' };
const ESPORTS: LiveCategory = { id: 'esports', titleKey: 'live.esports', order: 20, layout: 'list' };

const twitchAdapter: LiveProviderAdapter = {
  id: 'twitch',
  category: STREAMS,
  strategy: 'round-robin',
  refreshIntervalMs: 60_000,
  dormantSweepCycles: 5,
  preserveEndedPlayback: true,
  recognize(item, feedOrder) {
    const url = parseUrl(item.link);
    const channel = url && getTwitchChannel(url);
    if (!channel) return null;
    return candidateFor('twitch', channel.toLowerCase(), item, feedOrder);
  },
  check(candidates, signal) {
    return checkCandidates(candidates, signal, async ({ item, eventId: channel, key }) => (
      await probeTwitchStreamLive(item, signal)
        ? { key, status: 'live', data: { kind: 'twitch', channel, title: getTwitchStreamTitle(item.title, channel) } }
        : { key, status: 'offline' }
    ));
  },
  render({ event, onPlaybackChange }) {
    if (event.data.kind !== 'twitch') return null;
    const preview = getFeedItemPreview(event.candidate.item);
    return (
      <article className="live-event live-event--twitch">
        <TwitchPreview
          channel={event.data.channel}
          preview={preview ? { ...preview, alt: event.candidate.item.title } : null}
          onPreviewError={() => {}}
          isLive={!event.ended}
          onPlayerOpenChange={onPlaybackChange}
        />
        <h3><TwitchTitle text={event.data.title} /></h3>
      </article>
    );
  },
};

const hltvAdapter: LiveProviderAdapter = {
  id: 'hltv',
  category: ESPORTS,
  strategy: 'live-index',
  refreshIntervalMs: 60_000,
  dormantSweepCycles: 1,
  preserveEndedPlayback: false,
  recognize(item, feedOrder) {
    const url = parseUrl(item.link);
    if (!url || !isHltvMatchUrl(url)) return null;
    const eventId = url.pathname.match(/^\/matches\/(\d+)/)?.[1];
    return eventId ? candidateFor('hltv', eventId, item, feedOrder) : null;
  },
  async check(candidates, signal) {
    const liveIds = new Set((await getHltvLiveIndex(signal)).eventIds);
    const updates: LiveCheckUpdate[] = candidates
      .filter((candidate) => !liveIds.has(candidate.eventId))
      .map((candidate) => ({ key: candidate.key, status: 'offline' }));
    const liveCandidates = candidates.filter((candidate) => liveIds.has(candidate.eventId));
    const checked = await checkCandidates(liveCandidates, signal, async ({ item, key }) => {
      const preview = await getOpenGraphPreview(item.link, signal);
      const snapshot = preview.providerData?.provider === 'hltv' ? preview.providerData.snapshot : null;
      return snapshot?.status === 'live'
        ? { key, status: 'live', data: { kind: 'hltv', snapshot } }
        : { key, status: 'offline' };
    });
    return { updates: [...updates, ...checked.updates], failures: checked.failures };
  },
  render({ event }) {
    if (event.data.kind !== 'hltv' || !event.data.snapshot.teams) return null;
    return (
      <article className="live-event live-event--hltv">
        <HltvMatchup
          teams={event.data.snapshot.teams}
          href={event.candidate.item.link}
          snapshot={event.data.snapshot}
        />
      </article>
    );
  },
};

const oneFootballAdapter: LiveProviderAdapter = {
  id: 'onefootball',
  category: { id: 'football', titleKey: 'live.football', order: 30, layout: 'list', hideWhileLoading: true },
  strategy: 'round-robin',
  // Poll every minute; the BFF does not retain live match results.
  refreshIntervalMs: 60_000,
  dormantSweepCycles: 5,
  preserveEndedPlayback: false,
  recognize(item, feedOrder) {
    const url = parseUrl(item.link);
    if (!url || !isOneFootballMatchUrl(url)) return null;
    const eventId = url.pathname.split('/')[3]!;
    return candidateFor('onefootball', eventId, item, feedOrder);
  },
  check(candidates, signal) {
    return checkCandidates(candidates, signal, async ({ item, key }) => {
      const preview = await getOpenGraphPreview(item.link, signal);
      const snapshot = getOneFootballSnapshot(preview.providerData);
      return snapshot?.normalizedStatus === 'live'
        ? { key, status: 'live', data: { kind: 'onefootball', snapshot } }
        : { key, status: 'offline' };
    });
  },
  render({ event, t }) {
    if (event.data.kind !== 'onefootball') return null;
    return (
      <article className="live-event live-event--onefootball">
        <OneFootballMatch
          href={event.candidate.item.link}
          snapshot={event.data.snapshot}
          externalLinkHint={t('live.opensInNewTab')}
        />
      </article>
    );
  },
};

const liveAdapters: Partial<Record<FeedPluginId, LiveProviderAdapter>> = {
  twitch: twitchAdapter,
  hltv: hltvAdapter,
  onefootball: oneFootballAdapter,
};

export const liveProviderRegistry: readonly LiveProviderAdapter[] = feedPluginCatalog.flatMap((plugin) => {
  const adapter = plugin.live ? liveAdapters[plugin.id] : undefined;
  return adapter ? [adapter] : [];
});

function candidateFor(providerId: string, eventId: string, item: FeedItem, feedOrder: number): LiveCandidate {
  const key = `${providerId}:${eventId}`;
  return { key, providerId, eventId, deduplicationKey: key, item, feedOrder };
}

async function checkCandidates(
  candidates: readonly LiveCandidate[],
  signal: AbortSignal,
  load: (candidate: LiveCandidate) => Promise<LiveCheckUpdate>,
) {
  const updates: LiveCheckUpdate[] = [];
  let failures = 0;
  const batchSize = 4;
  for (let index = 0; index < candidates.length && !signal.aborted; index += batchSize) {
    const results = await Promise.allSettled(candidates.slice(index, index + batchSize).map(load));
    for (const result of results) {
      if (result.status === 'fulfilled') updates.push(result.value);
      else failures += 1;
    }
  }
  return { updates, failures };
}
