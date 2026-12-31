import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  BffHttpError,
  BffResponseError,
  BffTimeoutError,
} from './bffClient';
import { getLiquipediaMatchPreview } from './liquipedia';
import {
  getOpenGraphPreview,
  type HltvMatchSnapshot,
  type OpenGraphPreview,
} from './openGraph';
import { clearPreviewCache } from './previewQueue';
import { mergeHltvLiveData } from '../domain/remotePreview';
import { getCachedRemotePreview, loadRemotePreview } from './remotePreview';

vi.mock('./liquipedia');
vi.mock('./openGraph');

const LIQUIPEDIA_URL = 'https://liquipedia.net/dota2/Match:Example';
const OPEN_GRAPH_PREVIEW = {
  url: LIQUIPEDIA_URL,
  title: 'Team Spirit vs VP.P',
  description: null,
  image: null,
  video: null,
  siteName: 'Liquipedia',
  type: 'website',
  providerData: null,
};

afterEach(() => {
  clearPreviewCache();
  vi.useRealTimers();
  vi.resetAllMocks();
});

describe('loadRemotePreview', () => {
  it('provides prefetched metadata synchronously until it expires', async () => {
    vi.useFakeTimers();
    vi.mocked(getOpenGraphPreview).mockResolvedValue(OPEN_GRAPH_PREVIEW);
    expect(getCachedRemotePreview(LIQUIPEDIA_URL, 'open-graph')).toBeUndefined();
    await loadRemotePreview(LIQUIPEDIA_URL, 'open-graph', new AbortController().signal);
    expect(getCachedRemotePreview(LIQUIPEDIA_URL, 'open-graph'))
      .toEqual({ liquipediaMatch: null, openGraphPreview: OPEN_GRAPH_PREVIEW });
    expect(getCachedRemotePreview('https://example.com/other', 'open-graph')).toBeUndefined();
    vi.advanceTimersByTime(5 * 60_000);
    expect(getCachedRemotePreview(LIQUIPEDIA_URL, 'open-graph')).toBeUndefined();
  });

  it('recovers a shared preview after rate limiting without navigating away', async () => {
    vi.useFakeTimers();
    vi.mocked(getOpenGraphPreview)
      .mockRejectedValueOnce(new BffHttpError('Busy', 429, '/bff/open-graph'))
      .mockResolvedValue(OPEN_GRAPH_PREVIEW);
    const first = loadRemotePreview(LIQUIPEDIA_URL, 'open-graph', new AbortController().signal);
    const second = loadRemotePreview(LIQUIPEDIA_URL, 'open-graph', new AbortController().signal);

    await vi.advanceTimersByTimeAsync(1_000);

    await expect(first).resolves.toMatchObject({ openGraphPreview: OPEN_GRAPH_PREVIEW });
    await expect(second).resolves.toMatchObject({ openGraphPreview: OPEN_GRAPH_PREVIEW });
    expect(getOpenGraphPreview).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['invalid response', new BffResponseError('Invalid Liquipedia preview response', '/bff/liquipedia-match', 200)],
    ['unsupported markup', new BffHttpError('Liquipedia preview request failed with 422', 422, '/bff/liquipedia-match')],
  ])('falls back to Open Graph for %s', async (_label, error) => {
    vi.mocked(getLiquipediaMatchPreview).mockRejectedValue(error);
    vi.mocked(getOpenGraphPreview).mockResolvedValue(OPEN_GRAPH_PREVIEW);

    await expect(loadRemotePreview(LIQUIPEDIA_URL, 'liquipedia', new AbortController().signal))
      .resolves.toEqual({ liquipediaMatch: null, openGraphPreview: OPEN_GRAPH_PREVIEW });
    expect(getOpenGraphPreview).toHaveBeenCalledWith(LIQUIPEDIA_URL, expect.any(AbortSignal));
  });

  it.each([
    ['abort', new DOMException('The operation was aborted', 'AbortError')],
    ['invalid JSON', new BffResponseError('Invalid Liquipedia preview response', '/bff/liquipedia-match', 200, 'invalid-json')],
    ['timeout', new BffTimeoutError('/bff/liquipedia-match', 10_000)],
    ['upstream failure', new BffHttpError('Liquipedia preview request failed with 502', 502, '/bff/liquipedia-match')],
    ['auth failure', new BffHttpError('Liquipedia preview request failed with 401', 401, '/bff/liquipedia-match')],
    ['forbidden', new BffHttpError('Liquipedia preview request failed with 403', 403, '/bff/liquipedia-match')],
    ['transport failure', new TypeError('Failed to fetch')],
  ])('propagates %s instead of falling back', async (_label, error) => {
    vi.mocked(getLiquipediaMatchPreview).mockRejectedValue(error);

    await expect(loadRemotePreview(LIQUIPEDIA_URL, 'liquipedia', new AbortController().signal))
      .rejects.toBe(error);
    expect(getOpenGraphPreview).not.toHaveBeenCalled();
  });
});

describe('mergeHltvLiveData', () => {
  it('keeps loaded player stats when a live refresh has empty rows', () => {
    const previous: OpenGraphPreview = {
      url: 'https://www.hltv.org/matches/1/example',
      title: 'Example',
      description: null,
      image: null,
      video: null,
      siteName: 'HLTV.org',
      type: 'website',
      providerData: {
        provider: 'hltv' as const,
        snapshot: {
          startsAt: null,
          teams: [
            { name: 'Alpha', logo: null },
            { name: 'Bravo', logo: null },
          ] as [{ name: string; logo: null }, { name: string; logo: null }],
          status: 'live' as const,
          score: ['0', '1'] as [string, string],
          currentMap: { name: 'Dust2', score: ['6', '13'] as [string, string] },
          completedMaps: [],
          playerStats: [
            [{ nickname: 'one', kills: 10, deaths: 5, assists: 2, adr: 90 }],
            [{ nickname: 'two', kills: 12, deaths: 4, assists: 1, adr: 101 }],
          ],
          teamSides: ['ct', 't'] as ['ct', 't'],
        },
      },
    };
    const previousSnapshot = previous.providerData?.provider === 'hltv'
      ? previous.providerData.snapshot
      : null;
    if (!previousSnapshot) throw new Error('Expected an HLTV snapshot');
    const next: OpenGraphPreview = {
      ...previous,
      providerData: {
        provider: 'hltv',
        snapshot: {
          ...previousSnapshot,
          playerStats: [[], []] as [never[], never[]],
        },
      },
    };

    expect(hltvSnapshotOf(mergeHltvLiveData(next, previous))?.playerStats)
      .toEqual(previousSnapshot.playerStats);
  });

  it('does not reuse player stats or team sides across maps at the same series score', () => {
    const previous = createHltvPreview({ name: 'Dust2', score: ['13', '9'] }, []);
    const next = createHltvPreview({ name: 'Nuke', score: ['0', '0'] }, []);
    hltvSnapshotOf(previous)!.playerStats = [[{ nickname: 'A', kills: 12, deaths: 0, adr: 0 }], []];
    hltvSnapshotOf(next)!.teamSides = null;

    expect(hltvSnapshotOf(mergeHltvLiveData(next, previous))).toMatchObject({ playerStats: null, teamSides: null });
  });

  it('clears the previous map round history when the next map starts at 0:0', () => {
    const previous = createHltvPreview(
      { name: 'Dust2', score: ['13', '9'] },
      [{ round: 1, teamIndex: 0, outcome: 'ct_win' }],
    );
    const next = createHltvPreview(
      { name: 'Mirage', score: ['0', '0'] },
      [],
    );

    expect(hltvSnapshotOf(mergeHltvLiveData(next, previous))?.roundHistory)
      .toEqual([]);
  });

  it('clears stale non-empty history when the new map payload still contains old rounds', () => {
    const previous = createHltvPreview(
      { name: 'Ancient', score: ['13', '9'] },
      [{ round: 1, teamIndex: 0, outcome: 'ct_win' }],
    );
    const next = createHltvPreview(
      { name: 'Nuke', score: ['0', '0'] },
      [{ round: 1, teamIndex: 1, outcome: 't_win' }],
    );

    expect(hltvSnapshotOf(mergeHltvLiveData(next, previous))?.roundHistory)
      .toEqual([]);
  });
});

function createHltvPreview(
  currentMap: { name: string; score: [string, string] },
  roundHistory: HltvMatchSnapshot['roundHistory'],
): OpenGraphPreview {
  return {
    url: 'https://www.hltv.org/matches/1/example',
    title: 'Example',
    description: null,
    image: null,
    video: null,
    siteName: 'HLTV.org',
    type: 'website',
    providerData: {
      provider: 'hltv',
      snapshot: {
        startsAt: null,
        teams: [
          { name: 'Alpha', logo: null },
          { name: 'Bravo', logo: null },
        ],
        status: 'live',
        score: ['0', '1'],
        currentMap,
        completedMaps: [],
        roundHistory,
        playerStats: null,
        teamSides: ['ct', 't'],
      },
    },
  };
}

function hltvSnapshotOf(preview: OpenGraphPreview): HltvMatchSnapshot | null {
  return preview.providerData?.provider === 'hltv' ? preview.providerData.snapshot : null;
}
