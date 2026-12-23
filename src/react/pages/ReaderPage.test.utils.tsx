import { cleanup, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';

import { syncFeedItems } from '../services/feedItems';
import { snapshot } from '../services/feedItems.test.utils';
import type { FeedItem } from '../types';
import { FeatureUseCasesProvider } from '../state/FeatureUseCasesProvider';
import { NsfwPreferencesContext, type NsfwMode } from '../state/nsfwPreferencesContext';
import type { ReaderItemOrder } from '../state/readerItemOrder';
import { ReaderItemOrderPreferencesContext } from '../state/readerItemOrderPreferencesContext';
import { restoreLocalStorage } from '../testUtils';
import { PluginSettingsContext } from '../state/pluginSettingsContext';
import { PluginPreferencesContext } from '../state/pluginPreferencesContext';
import type { FeedPluginId } from '../domain/feedItemProviderPresentation';
import { ReaderPage } from './ReaderPage';

export const READER_ITEMS = [
  { id: 11, feedId: 2, link: 'https://example.com/one', title: 'First story', text: 'First summary' },
  { id: 10, feedId: 3, link: 'https://news.example.org/two', title: 'Second story', text: 'Second summary' },
];

export function renderReader(
  initialEntry = '/reader',
  nsfwMode: NsfwMode = 'blur',
  container?: HTMLElement,
  itemOrder: ReaderItemOrder = 'desc',
  hideTikTokItems = false,
  disabledPlugins: ReadonlySet<FeedPluginId> = new Set(),
) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <NsfwPreferencesContext value={{ nsfwMode, setNsfwMode: vi.fn() }}>
        <PluginSettingsContext value={{ values: { tiktok: { playbackMode: 'embed', hideItems: hideTikTokItems } }, setValue: vi.fn() }}>
          <ReaderItemOrderPreferencesContext value={{ itemOrder, setItemOrder: vi.fn() }}>
            <PluginPreferencesContext value={{ disabledPlugins, isPluginEnabled: (id) => !disabledPlugins.has(id), setPluginEnabled: vi.fn(), enableAllPlugins: vi.fn() }}>
              <FeatureUseCasesProvider><ReaderPage /></FeatureUseCasesProvider>
            </PluginPreferencesContext>
          </ReaderItemOrderPreferencesContext>
        </PluginSettingsContext>
      </NsfwPreferencesContext>
    </MemoryRouter>,
    container ? { container } : undefined,
  );
}

/** Holds synchronization open so a test can publish pages and settle it. */
export function deferSync() {
  let onProgress: Parameters<typeof syncFeedItems>[2];
  let finish!: (items: FeedItem[]) => void;
  let fail!: (error: Error) => void;
  vi.mocked(syncFeedItems).mockImplementation((_user, _signal, progress) => {
    onProgress = progress;
    return new Promise((resolve, reject) => {
      finish = (items) => resolve(snapshot(items));
      fail = reject;
    });
  });
  return {
    publish: (items: FeedItem[]) => onProgress?.(items),
    finish: (items: FeedItem[]) => finish(items),
    fail: (error: Error) => fail(error),
  };
}

export function renderReaderInMain() {
  const main = document.createElement('main');
  document.body.append(main);
  renderReader('/reader', 'blur', main);
  return main;
}

export function resetReaderPageTest(): void {
  cleanup();
  document.querySelectorAll('main').forEach((main) => main.remove());
  restoreLocalStorage();
  vi.restoreAllMocks();
  vi.resetAllMocks();
}
