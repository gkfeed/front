import type { ReactNode } from 'react';
import type { TFunction } from 'i18next';

import { checkHltv, checkKick, checkOneFootball, checkTwitch } from '../../adapters/live/liveChecks';
import { parseUrl } from '../../domain/feedItemUrls';
import { isHltvMatchUrl, isOneFootballMatchUrl } from '../../../../shared/urlRules';
import { OneFootballMatch } from '../previews/OneFootballMatch';
import { HltvMatchup } from '../previews/HltvMatchup';
import { KickPreview } from '../previews/KickPreview';
import { TwitchPreview } from '../previews/TwitchPreview';
import { TwitchTitle } from '../TwitchTitle';
import { getFeedItemPreview } from '../../domain/feedItemLocalPreview';
import { getKickChannel } from '../../domain/kickStream';
import { getTwitchChannel } from '../../domain/twitchPreview';
import type { FeedItem } from '../../types';
import type {
  LiveCandidate,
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

type BuiltInLiveAdapter = LiveProviderAdapter & { id: FeedPluginId };

const STREAMS: LiveCategory = { id: 'streams', titleKey: 'live.streams', order: 10, layout: 'grid' };
const ESPORTS: LiveCategory = { id: 'esports', titleKey: 'live.esports', order: 20, layout: 'list' };

const twitchAdapter: BuiltInLiveAdapter = {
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
    return candidateFor('twitch', channel.toLowerCase(), `twitch:${channel.toLowerCase()}`, item, feedOrder);
  },
  check: checkTwitch,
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

const kickAdapter: BuiltInLiveAdapter = {
  id: 'kick',
  category: STREAMS,
  strategy: 'round-robin',
  refreshIntervalMs: 60_000,
  dormantSweepCycles: 5,
  preserveEndedPlayback: true,
  recognize(item, feedOrder) {
    const url = parseUrl(item.link);
    const channel = url && getKickChannel(url)?.toLowerCase();
    return channel ? candidateFor('kick', channel, `kick:${channel}`, item, feedOrder) : null;
  },
  check: checkKick,
  render({ event, onPlaybackChange }) {
    if (event.data.kind !== 'kick') return null;
    const preview = getFeedItemPreview(event.candidate.item);
    return (
      <article className="live-event live-event--kick">
        <KickPreview
          channel={event.data.channel}
          preview={preview ? { ...preview, alt: event.candidate.item.title } : null}
          onPreviewError={() => {}}
          isLive={!event.ended}
          onPlayerOpenChange={onPlaybackChange}
        />
        <h3>{event.data.title}</h3>
      </article>
    );
  },
};

const hltvAdapter: BuiltInLiveAdapter = {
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
    return eventId ? candidateFor('hltv', eventId, `hltv:${eventId}`, item, feedOrder) : null;
  },
  check: checkHltv,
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

const oneFootballAdapter: BuiltInLiveAdapter = {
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
    return candidateFor('onefootball', eventId, `onefootball:${eventId}`, item, feedOrder);
  },
  check: checkOneFootball,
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

const liveAdapters: Partial<Record<FeedPluginId, BuiltInLiveAdapter>> = {
  twitch: twitchAdapter,
  kick: kickAdapter,
  hltv: hltvAdapter,
  onefootball: oneFootballAdapter,
};

export const liveProviderRegistry: readonly BuiltInLiveAdapter[] = feedPluginCatalog.flatMap((plugin) => {
  const adapter = plugin.live ? liveAdapters[plugin.id] : undefined;
  return adapter ? [adapter] : [];
});

function candidateFor(
  providerId: string,
  eventId: string,
  deduplicationKey: string,
  item: FeedItem,
  feedOrder: number,
): LiveCandidate {
  return { key: `${providerId}:${eventId}`, providerId, eventId, deduplicationKey, item, feedOrder };
}
