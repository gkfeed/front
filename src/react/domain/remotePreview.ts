import type { HltvMatchSnapshot, OpenGraphPreview } from '../../../shared/previewContracts';
import { getHltvSnapshot } from '../../../shared/providerData/hltv';

import { isRedditPlaceholder } from './feedItemUrls';
import type { RemotePreview } from './feedItemCardContracts';
import type { FeedItemProvider } from './feedItemPreviewTypes';

export const EMPTY_REMOTE_PREVIEW: RemotePreview = {
  liquipediaMatch: null,
  openGraphPreview: null,
};

/** Cached BFF responses can contain capabilities of a now-disabled provider. */
export function filterRemotePreviewForProvider(
  preview: RemotePreview,
  provider: FeedItemProvider,
): RemotePreview {
  const openGraph = preview.openGraphPreview;
  return {
    liquipediaMatch: provider === 'liquipedia' ? preview.liquipediaMatch : null,
    openGraphPreview: openGraph ? {
      ...openGraph,
      image: provider === 'reddit' && openGraph.image && isRedditPlaceholder(openGraph.image)
        ? null : openGraph.image,
      providerData: openGraph.providerData?.provider === provider ? openGraph.providerData : null,
      // Provider proxy endpoints are not ordinary Open Graph media.
      video: provider === 'generic' && openGraph.video?.startsWith('/bff/') ? null : openGraph.video,
    } : null,
  };
}

export function mergeHltvLiveData(
  next: OpenGraphPreview,
  previous: OpenGraphPreview | null,
): OpenGraphPreview {
  const nextSnapshot = getHltvSnapshot(next.providerData);
  const previousSnapshot = getHltvSnapshot(previous?.providerData);
  if (!nextSnapshot) return next;

  if (previous && previousSnapshot?.status === 'live' && nextSnapshot.status === 'scheduled') {
    return previous;
  }
  if (
    !previous
    || nextSnapshot.status !== 'live'
    || !previousSnapshot
    || !sameMatchScore(nextSnapshot.score, previousSnapshot.score)
  ) return next;

  const currentMapChanged = hasCurrentMapChanged(nextSnapshot, previousSnapshot);

  return {
    ...next,
    providerData: {
      provider: 'hltv',
      snapshot: {
        ...nextSnapshot,
        currentMap: nextSnapshot.currentMap ?? previousSnapshot.currentMap,
        completedMaps: nextSnapshot.completedMaps?.length
          ? nextSnapshot.completedMaps
          : previousSnapshot.completedMaps,
        roundHistory: currentMapChanged
          ? nextSnapshot.currentMap && isZeroMapScore(nextSnapshot.currentMap.score)
            ? []
            : nextSnapshot.roundHistory ?? null
          : nextSnapshot.roundHistory?.length
            ? nextSnapshot.roundHistory
            : previousSnapshot.roundHistory,
        playerStats: currentMapChanged || hasPlayerStats(nextSnapshot.playerStats)
          ? nextSnapshot.playerStats
          : previousSnapshot.playerStats,
        teamSides: currentMapChanged ? nextSnapshot.teamSides : nextSnapshot.teamSides ?? previousSnapshot.teamSides,
      },
    },
  };
}

function hasCurrentMapChanged(
  next: HltvMatchSnapshot,
  previous: HltvMatchSnapshot,
): boolean {
  if (!next.currentMap || !previous.currentMap) return false;
  if (next.currentMap.name !== previous.currentMap.name) return true;

  return isZeroMapScore(next.currentMap.score)
    && !isZeroMapScore(previous.currentMap.score);
}

function isZeroMapScore(score: [string, string]): boolean {
  return score[0] === '0' && score[1] === '0';
}

function sameMatchScore(
  first: HltvMatchSnapshot['score'],
  second: HltvMatchSnapshot['score'],
): boolean {
  return Boolean(
    first
    && second
    && first[0] === second[0]
    && first[1] === second[1],
  );
}

function hasPlayerStats(snapshot: HltvMatchSnapshot['playerStats']): boolean {
  return Boolean(snapshot?.some((team) => team.length > 0));
}
