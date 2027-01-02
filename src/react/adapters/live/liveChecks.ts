import type { LiveCheckUpdate, LiveProviderRuntime } from '../../domain/liveEvents';
import { getStreamTitle } from '../../domain/streamTitle';
import { getOneFootballSnapshot } from '../../../../shared/providerData/oneFootball';
import { getHltvLiveIndex } from '../../services/hltvLive';
import { probeKickStream } from '../../services/kickLiveProbe';
import { getOpenGraphPreview } from '../../services/openGraph';
import { probeTwitchStreamLive } from '../../services/twitchLiveProbe';

export const checkTwitch: LiveProviderRuntime['check'] = async (candidates, signal) => {
  const settled = await settleInBatches(candidates, 4, async (candidate) => ({
    candidate,
    live: await probeTwitchStreamLive(candidate.item, signal),
  }), signal);
  const updates: LiveCheckUpdate[] = [];
  let failures = 0;
  for (const result of settled) {
    if (result.status === 'rejected') {
      failures += 1;
      continue;
    }
    const { candidate, live } = result.value;
    const channel = candidate.eventId;
    updates.push(live ? {
      key: candidate.key,
      status: 'live',
      data: {
        kind: 'twitch',
        channel,
        title: getStreamTitle(candidate.item.title, channel),
      },
    } : { key: candidate.key, status: 'offline' });
  }
  return { updates, failures };
};

export const checkKick: LiveProviderRuntime['check'] = async (candidates, signal) => {
  const settled = await settleInBatches(candidates, 4, async ({ key, eventId: channel }): Promise<LiveCheckUpdate> => {
    const stream = await probeKickStream(channel, signal);
    return stream
      ? { key, status: 'live', data: { kind: 'kick', channel, title: stream.title } }
      : { key, status: 'offline' };
  }, signal);
  return {
    updates: settled.flatMap((result) => result.status === 'fulfilled' ? [result.value] : []),
    failures: settled.filter((result) => result.status === 'rejected').length,
  };
};

export const checkHltv: LiveProviderRuntime['check'] = async (candidates, signal) => {
  const liveIds = new Set((await getHltvLiveIndex(signal)).eventIds);
  const updates: LiveCheckUpdate[] = candidates
    .filter((candidate) => !liveIds.has(candidate.eventId))
    .map((candidate) => ({ key: candidate.key, status: 'offline' }));
  const liveCandidates = candidates.filter((candidate) => liveIds.has(candidate.eventId));
  const settled = await settleInBatches(liveCandidates, 4, async (candidate) => ({
    candidate,
    preview: await getOpenGraphPreview(candidate.item.link, signal),
  }), signal);
  let failures = 0;
  for (const result of settled) {
    if (result.status === 'rejected') {
      failures += 1;
      continue;
    }
    const { candidate, preview } = result.value;
    const snapshot = preview.providerData?.provider === 'hltv'
      ? preview.providerData.snapshot
      : null;
    updates.push(snapshot?.status === 'live'
      ? { key: candidate.key, status: 'live', data: { kind: 'hltv', snapshot } }
      : { key: candidate.key, status: 'offline' });
  }
  return { updates, failures };
};

export const checkOneFootball: LiveProviderRuntime['check'] = async (candidates, signal) => {
  const settled = await settleInBatches(candidates, 4, async (candidate): Promise<LiveCheckUpdate> => {
    const preview = await getOpenGraphPreview(candidate.item.link, signal);
    const snapshot = getOneFootballSnapshot(preview.providerData);
    return snapshot?.normalizedStatus === 'live'
      ? { key: candidate.key, status: 'live', data: { kind: 'onefootball', snapshot } }
      : { key: candidate.key, status: 'offline' };
  }, signal);
  return {
    updates: settled.flatMap((result) => result.status === 'fulfilled' ? [result.value] : []),
    failures: settled.filter((result) => result.status === 'rejected').length,
  };
};

async function settleInBatches<T, R>(
  values: readonly T[],
  batchSize: number,
  load: (value: T) => Promise<R>,
  signal: AbortSignal,
): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = [];
  for (let index = 0; index < values.length; index += batchSize) {
    if (signal.aborted) break;
    results.push(...await Promise.allSettled(values.slice(index, index + batchSize).map(load)));
  }
  return results;
}
