import type { HltvMatchSnapshot, HltvProviderData, OpenGraphPreview } from '../shared/previewContracts.js';

type PreviewFixture = Pick<OpenGraphPreview, 'url'> & Partial<OpenGraphPreview>;

export function makeOpenGraphPreview(
  preview: PreviewFixture,
): OpenGraphPreview {
  return {
    title: null,
    description: null,
    image: null,
    video: null,
    siteName: null,
    type: null,
    providerData: null,
    ...preview,
  };
}

export function makeHltvPreview(
  preview: PreviewFixture,
  snapshot: Pick<HltvMatchSnapshot, 'status'> & Partial<HltvMatchSnapshot>,
): OpenGraphPreview & { providerData: HltvProviderData } {
  return {
    ...makeOpenGraphPreview(preview),
    providerData: {
      provider: 'hltv',
      snapshot: {
        startsAt: null,
        teams: null,
        score: null,
        currentMap: null,
        completedMaps: null,
        playerStats: null,
        teamSides: null,
        ...snapshot,
      },
    },
  };
}
