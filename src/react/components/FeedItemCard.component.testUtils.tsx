// @vitest-environment jsdom

import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

import type { HltvMatchSnapshot, HltvProviderData, OpenGraphPreview } from '../../../shared/previewContracts';
import { getLiquipediaMatchPreview } from '../services/liquipedia';
import { getOpenGraphPreview } from '../services/openGraph';
import { getArticle } from '../services/article';
import { clearPreviewCache } from '../services/previewQueue';
import type { FeedItem } from '../types';

vi.mock('../services/openGraph');
vi.mock('../services/liquipedia');
vi.mock('../services/article');

export const getPreview = vi.mocked(getOpenGraphPreview);
export const getArticlePreview = vi.mocked(getArticle);
export const getLiquipediaPreview = vi.mocked(getLiquipediaMatchPreview);
export const item: FeedItem = {
  id: 1,
  feedId: 2,
  link: 'https://example.com/story',
  title: 'Story',
  text: '',
};

type PreviewFixture = Pick<OpenGraphPreview, 'url'> & Partial<OpenGraphPreview>;

export function makeOpenGraphPreview(preview: PreviewFixture): OpenGraphPreview {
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

afterEach(() => {
  cleanup();
  clearPreviewCache();
  vi.useRealTimers();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});
