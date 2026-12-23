// @vitest-environment jsdom

import type { ReactNode } from 'react';
import { prefetchTikTok } from '../services/tiktokPrefetch';
import { PluginSettingsContext } from '../state/pluginSettingsContext';

vi.mock('../services/tiktokPrefetch', () => ({ prefetchTikTok: vi.fn() }));
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { FeatureUseCases } from '../application/featureComposition';
import { FeatureUseCasesContext } from '../state/featureUseCasesContext';
import type { FeedItem } from '../types';
import { PluginPreferencesProvider } from '../state/PluginPreferencesProvider';
import { usePluginPreferences } from '../state/pluginPreferencesContext';
import { restoreLocalStorage, stubLocalStorage } from '../testUtils';
import {
  REVIEW_PREVIEW_PREFETCH_COUNT,
  useReviewPreviewPrefetch,
} from './useReviewPreviewPrefetch';

const EMPTY_REMOTE_PREVIEW = {
  liquipediaMatch: null,
  openGraphPreview: null,
};

afterEach(() => {
  vi.restoreAllMocks();
  restoreLocalStorage();
});

describe('useReviewPreviewPrefetch', () => {
  it('does not serialize the visible item body when retaining story prefetches', () => {
    const text = `<img src="data:image/jpeg;base64,${'A'.repeat(2_000_000)}">`;
    const stringify = vi.spyOn(JSON, 'stringify');
    const item = { ...createItem(1), text };
    const { unmount } = renderHook(() => useReviewPreviewPrefetch({
      enabled: true, items: [item], activeReviewIds: [1],
    }), { wrapper: createWrapper(vi.fn().mockResolvedValue(EMPTY_REMOTE_PREVIEW)) });
    expect(stringify.mock.calls.some(([value]) => Array.isArray(value) && value.includes(text))).toBe(false);
    unmount();
  });

  it('prefetches at most two upcoming TikToks in preview mode and retains the current request', async () => {
    const dispose = vi.fn();
    vi.mocked(prefetchTikTok).mockReturnValue(dispose);
    const items = [1, 2, 3, 4].map((id) => ({
      ...createItem(id), link: `https://www.tiktok.com/@creator/video/${id}`,
    }));
    const Wrapper = createWrapper(vi.fn().mockResolvedValue(EMPTY_REMOTE_PREVIEW));
    const preferences = { values: { tiktok: { playbackMode: 'preview', hideItems: false } }, setValue: vi.fn() };
    const { rerender, unmount } = renderHook(({ ids }) => useReviewPreviewPrefetch({ enabled: true, items, activeReviewIds: ids }), {
      initialProps: { ids: [1, 2, 3, 4] },
      wrapper: ({ children }) => <Wrapper><PluginSettingsContext value={preferences}>{children}</PluginSettingsContext></Wrapper>,
    });
    await waitFor(() => expect(prefetchTikTok).toHaveBeenCalledTimes(2));
    expect(vi.mocked(prefetchTikTok).mock.calls.map(([url]) => url)).toEqual([items[1]!.link, items[2]!.link]);
    rerender({ ids: [2, 3, 4] });
    await waitFor(() => expect(prefetchTikTok).toHaveBeenCalledTimes(3));
    expect(dispose).not.toHaveBeenCalled();
    rerender({ ids: [3, 4] });
    expect(dispose).toHaveBeenCalledTimes(1);
    unmount();
    expect(dispose).toHaveBeenCalledTimes(3);
  });

  it('aborts pending work on plugin policy changes, even if the fallback uses the same source', async () => {
    stubLocalStorage();
    const loadRemotePreview = vi.fn<(url: string, source: string, signal: AbortSignal) => Promise<typeof EMPTY_REMOTE_PREVIEW>>(() => new Promise(() => {}));
    const items = [createItem(1), { ...createItem(2), link: 'https://www.hltv.org/matches/123/example' }];
    const Wrapper = createWrapper(loadRemotePreview);
    const { result } = renderHook(() => {
      useReviewPreviewPrefetch({ enabled: true, items, activeReviewIds: [1, 2] });
      return usePluginPreferences();
    }, { wrapper: ({ children }) => <Wrapper><PluginPreferencesProvider>{children}</PluginPreferencesProvider></Wrapper> });

    await waitFor(() => expect(loadRemotePreview).toHaveBeenCalledOnce());
    const firstSignal = loadRemotePreview.mock.calls[0]![2] as AbortSignal;
    act(() => result.current.setPluginEnabled('hltv', false));
    expect(firstSignal.aborted).toBe(true);
    await waitFor(() => expect(loadRemotePreview).toHaveBeenCalledTimes(2));
    expect((loadRemotePreview.mock.calls[1]![2] as AbortSignal).aborted).toBe(false);
  });

  it('buffers the next story and a candidate from another source, keeping overlapping work', async () => {
    const createElement = vi.spyOn(document, 'createElement');
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
    const loadRemotePreview = vi.fn().mockResolvedValue(EMPTY_REMOTE_PREVIEW);
    const items = [1, 2, 3, 4, 5].map((id) => ({
      ...createItem(id), feedId: id < 4 ? 1 : id === 4 ? 2 : 3,
      title: 'inst: author', link: `https://tempfile.org/${id}/download`,
    }));
    const { rerender } = renderHook(({ enabled, ids, feedItems }) => useReviewPreviewPrefetch({
      enabled, items: feedItems, activeReviewIds: ids,
    }), { initialProps: { enabled: true, ids: [1, 2, 3, 4, 5], feedItems: items }, wrapper: createWrapper(loadRemotePreview) });

    const videos = () => createElement.mock.results
      .map((result) => result.value as HTMLElement)
      .filter((element) => element.tagName === 'VIDEO') as HTMLVideoElement[];
    await waitFor(() => expect(videos()).toHaveLength(2));
    expect(videos().map((video) => video.src)).toEqual([items[1]!.link, items[3]!.link]);
    const nextSource = videos()[1]!;
    rerender({ enabled: true, ids: [2, 4, 3, 5], feedItems: items.map((item) => ({ ...item })) });
    await waitFor(() => expect(videos()).toHaveLength(3));
    expect(nextSource.src).toBe(items[3]!.link);
    expect(videos()[0]!.src).toBe(items[1]!.link);
    expect(videos()[2]!.src).toBe(items[2]!.link);
    rerender({ enabled: true, ids: [4, 3, 5], feedItems: items });
    expect(videos()[0]!.hasAttribute('src')).toBe(false);
    rerender({ enabled: false, ids: [4, 3, 5], feedItems: items });
    expect(videos().every((video) => !video.hasAttribute('src'))).toBe(true);
  });

  it('keeps video buffering bounded when a large queue changes order', async () => {
    const createElement = vi.spyOn(document, 'createElement');
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
    const items = Array.from({ length: 1200 }, (_, index) => ({
      ...createItem(index + 1), feedId: index === 899 ? 2 : 1,
      title: 'inst: author', link: `https://tempfile.org/${index + 1}/download`,
    }));
    const ids = items.map(({ id }) => id);
    const { rerender } = renderHook(({ activeReviewIds }) => useReviewPreviewPrefetch({
      enabled: true, items, activeReviewIds,
    }), { initialProps: { activeReviewIds: ids }, wrapper: createWrapper(vi.fn().mockResolvedValue(EMPTY_REMOTE_PREVIEW)) });
    const videos = () => createElement.mock.results
      .map((result) => result.value as HTMLElement)
      .filter((element) => element.tagName === 'VIDEO') as HTMLVideoElement[];
    await waitFor(() => expect(videos()).toHaveLength(2));
    expect(videos().map((video) => video.src)).toEqual([items[1]!.link, items[899]!.link]);
    rerender({ activeReviewIds: [1, 2, 900, ...ids.filter((id) => id > 2 && id !== 900)] });
    await new Promise((resolve) => window.setTimeout(resolve, 10));
    expect(videos()).toHaveLength(2);
    expect(videos()[1]!.src).toBe(items[899]!.link);
  });

  it('releases buffered stories when the Instagram plugin is disabled', async () => {
    stubLocalStorage();
    const createElement = vi.spyOn(document, 'createElement');
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
    const items = [1, 2].map((id) => ({
      ...createItem(id), title: 'inst: author', link: `https://tempfile.org/${id}/download`,
    }));
    const Wrapper = createWrapper(vi.fn().mockResolvedValue(EMPTY_REMOTE_PREVIEW));
    const { result } = renderHook(() => {
      useReviewPreviewPrefetch({ enabled: true, items, activeReviewIds: [1, 2] });
      return usePluginPreferences();
    }, { wrapper: ({ children }) => <Wrapper><PluginPreferencesProvider>{children}</PluginPreferencesProvider></Wrapper> });
    await waitFor(() => expect(createElement.mock.results.some((entry) => (entry.value as HTMLElement).tagName === 'VIDEO')).toBe(true));
    const video = createElement.mock.results.find((entry) => (entry.value as HTMLElement).tagName === 'VIDEO')!.value as HTMLVideoElement;
    act(() => result.current.setPluginEnabled('instagram', false));
    expect(video.hasAttribute('src')).toBe(false);
  });

  it('allows only the current story to take its prefetch and leaves that video owned by the player', async () => {
    const createElement = vi.spyOn(document, 'createElement');
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
    const items = [1, 2, 3].map((id) => ({
      ...createItem(id), title: 'inst: author', link: `https://upload.example.test/files/${id}`,
    }));
    const { result, rerender, unmount } = renderHook(({ ids, feedItems }) => useReviewPreviewPrefetch({
      enabled: true, items: feedItems, activeReviewIds: ids,
    }), {
      initialProps: { ids: [1, 2, 3], feedItems: items },
      wrapper: createWrapper(vi.fn().mockResolvedValue(EMPTY_REMOTE_PREVIEW)),
    });

    const videos = () => createElement.mock.results
      .map(({ value }) => value as HTMLElement)
      .filter((element) => element.tagName === 'VIDEO') as HTMLVideoElement[];
    await waitFor(() => expect(videos()).toHaveLength(2));
    const [next, later] = videos();
    expect(result.current.takeStoryVideo?.(items[1]!.link)).toBeUndefined();

    const changed = items.map((item) => item.id === 2 ? { ...item, title: 'inst: updated' } : item);
    rerender({ ids: [2, 3], feedItems: changed });
    expect(result.current.takeStoryVideo?.(items[1]!.link)).toBeUndefined();
    expect(next?.hasAttribute('src')).toBe(false);

    rerender({ ids: [3], feedItems: changed });
    expect(result.current.takeStoryVideo?.(items[2]!.link)).toBe(later);
    unmount();
    expect(later?.src).toBe(items[2]!.link);
  });

  it('warms distant same-source cards and the priority alternative before a quick delete', async () => {
    const load = vi.fn(() => new Promise<typeof EMPTY_REMOTE_PREVIEW>(() => undefined));
    const items = Array.from({ length: 3000 }, (_, i) => createItem(i + 1));
    for (const index of [1, 2500, 2999]) items[index]!.feedId = 1;
    const ids = items.map(({ id }) => id).filter((id) => id !== 2);
    const { result, rerender } = renderHook(({ activeReviewIds }) => useReviewPreviewPrefetch({
      enabled: true, items, activeReviewIds,
    }), { initialProps: { activeReviewIds: ids }, wrapper: createWrapper(load) });

    expect(result.current.nextItems.slice(0, 4).map(({ id }) => id)).toEqual([2501, 3, 3000, 4]);
    await waitFor(() => expect(load).toHaveBeenCalledTimes(REVIEW_PREVIEW_PREFETCH_COUNT));
    expect(load).toHaveBeenNthCalledWith(1, items[2500]!.link, 'open-graph', expect.any(AbortSignal), 1);
    expect(load).toHaveBeenNthCalledWith(2, items[2]!.link, 'open-graph', expect.any(AbortSignal), 2);
    rerender({ activeReviewIds: [2501, ...ids.filter((id) => id !== 1 && id !== 2501)] });
    expect(result.current.nextItems[0]?.id).toBe(3000);
  });

  it('prefetches only the next few remote previews in queue order', async () => {
    const loadRemotePreview = vi.fn().mockResolvedValue(EMPTY_REMOTE_PREVIEW);
    const items = Array.from({ length: 13 }, (_, index) => createItem(index + 1));

    renderHook(() => useReviewPreviewPrefetch({
      enabled: true,
      items,
      activeReviewIds: items.map((item) => item.id),
    }), { wrapper: createWrapper(loadRemotePreview) });

    await waitFor(() => expect(loadRemotePreview).toHaveBeenCalledTimes(REVIEW_PREVIEW_PREFETCH_COUNT));
    expect(loadRemotePreview.mock.calls.map(([url]) => url)).toEqual(
      items.slice(1, REVIEW_PREVIEW_PREFETCH_COUNT + 1).map((item) => item.link),
    );
  });

  it('keeps the first upcoming card when the visible card is missing from the snapshot', async () => {
    const load = vi.fn().mockResolvedValue(EMPTY_REMOTE_PREVIEW);
    const items = [createItem(2), createItem(3)];
    const { result } = renderHook(() => useReviewPreviewPrefetch({
      enabled: true, items, activeReviewIds: [1, 3, 2],
    }), { wrapper: createWrapper(load) });

    expect(result.current.nextItems).toEqual([items[1], items[0]]);
    await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
    expect(load.mock.calls.map(([url]) => url)).toEqual([items[1].link, items[0].link]);
  });

  it('does not prefetch while disabled', async () => {
    const loadRemotePreview = vi.fn().mockResolvedValue(EMPTY_REMOTE_PREVIEW);
    const items = [createItem(1), createItem(2)];

    renderHook(() => useReviewPreviewPrefetch({
      enabled: false,
      items,
      activeReviewIds: items.map((item) => item.id),
    }), { wrapper: createWrapper(loadRemotePreview) });

    await new Promise((resolve) => window.setTimeout(resolve, 0));
    expect(loadRemotePreview).not.toHaveBeenCalled();
  });

  it('aborts displaced prefetches and releases remaining work on unmount', async () => {
    const signals: AbortSignal[] = [];
    const loadRemotePreview = vi.fn((
      _url: string,
      _isLiquipedia: boolean,
      signal: AbortSignal,
    ) => {
      signals.push(signal);
      return new Promise<typeof EMPTY_REMOTE_PREVIEW>(() => undefined);
    });
    const items = [1, 2, 3, 4].map((id) => createItem(id));
    const { rerender, unmount } = renderHook(
      ({ activeReviewIds }: { activeReviewIds: number[] }) => useReviewPreviewPrefetch({
        enabled: true,
        items,
        activeReviewIds,
      }),
      {
        initialProps: { activeReviewIds: [1, 2] },
        wrapper: createWrapper(loadRemotePreview),
      },
    );

    await waitFor(() => expect(signals).toHaveLength(1));
    const firstSignal = signals[0]!;
    rerender({ activeReviewIds: [3, 4] });
    expect(firstSignal.aborted).toBe(true);
    await waitFor(() => expect(signals).toHaveLength(2));
    const secondSignal = signals[1]!;
    unmount();
    expect(firstSignal.aborted).toBe(true);
    expect(secondSignal.aborted).toBe(true);
  });

  it('updates queued priorities before cancelling a displaced request', async () => {
    const events: string[] = [];
    const load = vi.fn((_url: string, _source: string, signal: AbortSignal) => {
      signal.addEventListener('abort', () => events.push('abort'));
      return new Promise<typeof EMPTY_REMOTE_PREVIEW>(() => undefined);
    });
    const reprioritize = vi.fn((url: string, source: string, priority: number) => {
      events.push(`${source}:${url}:${priority}`);
    });
    const items = Array.from({ length: 13 }, (_, index) => createItem(index + 1));
    const { rerender } = renderHook(
      ({ activeReviewIds }: { activeReviewIds: number[] }) => useReviewPreviewPrefetch({ enabled: true, items, activeReviewIds }),
      { initialProps: { activeReviewIds: items.map(({ id }) => id) }, wrapper: createWrapper(load, reprioritize) },
    );
    await waitFor(() => expect(load).toHaveBeenCalledTimes(10));
    events.length = 0;
    rerender({ activeReviewIds: [1, 10, 11, 12, 13] });
    const priorityIndex = events.indexOf(`open-graph:${items[9]!.link}:1`);
    expect(priorityIndex).toBeGreaterThanOrEqual(0);
    expect(events.indexOf('abort')).toBeGreaterThan(priorityIndex);
  });

  it('does not resubscribe to an overlapping pending prefetch after navigation', async () => {
    const loadRemotePreview = vi.fn(() => (
      new Promise<typeof EMPTY_REMOTE_PREVIEW>(() => undefined)
    ));
    const items = [1, 2, 3].map((id) => createItem(id));
    const { rerender } = renderHook(
      ({ activeReviewIds }: { activeReviewIds: number[] }) => useReviewPreviewPrefetch({
        enabled: true,
        items,
        activeReviewIds,
      }),
      {
        initialProps: { activeReviewIds: [1, 2, 3] },
        wrapper: createWrapper(loadRemotePreview),
      },
    );

    await waitFor(() => expect(loadRemotePreview).toHaveBeenCalledTimes(2));
    rerender({ activeReviewIds: [2, 3] });
    await new Promise((resolve) => window.setTimeout(resolve, 0));

    expect(loadRemotePreview).toHaveBeenCalledTimes(2);
  });

  it('bounds pending work during rapid navigation and releases it when review finishes', async () => {
    const signals: AbortSignal[] = [];
    const loadRemotePreview = vi.fn((_url: string, _source: string, signal: AbortSignal) => {
      signals.push(signal);
      return new Promise<typeof EMPTY_REMOTE_PREVIEW>(() => undefined);
    });
    const items = Array.from({ length: 20 }, (_, index) => createItem(index + 1));
    const ids = items.map((item) => item.id);
    const { rerender } = renderHook(
      ({ activeReviewIds }: { activeReviewIds: number[] }) => useReviewPreviewPrefetch({
        enabled: true,
        items,
        activeReviewIds,
      }),
      { initialProps: { activeReviewIds: ids }, wrapper: createWrapper(loadRemotePreview) },
    );

    for (let index = 0; index < ids.length; index += 1) {
      rerender({ activeReviewIds: ids.slice(index) });
      await new Promise((resolve) => window.setTimeout(resolve, 20));
      expect(signals.filter((signal) => !signal.aborted).length)
        .toBeLessThanOrEqual(REVIEW_PREVIEW_PREFETCH_COUNT + 1);
    }

    expect(loadRemotePreview).toHaveBeenCalledTimes(items.length - 1);
    rerender({ activeReviewIds: [] });
    expect(signals.every((signal) => signal.aborted)).toBe(true);
  });
});

function createWrapper(loadRemotePreview: ReturnType<typeof vi.fn>, reprioritizeRemotePreview?: ReturnType<typeof vi.fn>) {
  const useCases = {
    preview: { loadRemotePreview, reprioritizeRemotePreview },
  } as unknown as FeatureUseCases;

  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <FeatureUseCasesContext value={useCases}>
        {children}
      </FeatureUseCasesContext>
    );
  };
}

function createItem(id: number): FeedItem {
  return {
    id,
    feedId: id,
    link: `https://example.com/story-${id}`,
    title: `Story ${id}`,
    text: '',
  };
}
