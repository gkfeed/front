// @vitest-environment jsdom

import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeAll, vi } from 'vitest';

import { getLiquipediaMatchPreview } from '../services/liquipedia';
import { getOpenGraphPreview } from '../services/openGraph';
import { getArticle } from '../services/article';
import { clearPreviewCache } from '../services/previewQueue';
import type { FeedItem } from '../types';
import { FeedItemCard } from './FeedItemCard';
import { feedPluginUiCatalog } from './providers/feedPluginUiCatalog';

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

export function renderFeedItem(overrides: Partial<FeedItem> = {}) {
  return render(<FeedItemCard item={{ ...item, ...overrides }} />);
}

/** Load lazy provider cards up front, so a slow import does not use up the first query's timeout. */
export function preloadProviderCards(...providers: (keyof typeof feedPluginUiCatalog)[]) {
  beforeAll(async () => {
    await Promise.all(providers.map((provider) => feedPluginUiCatalog[provider].loadUi()));
  });
}

afterEach(() => {
  cleanup();
  clearPreviewCache();
  vi.useRealTimers();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});
