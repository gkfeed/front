import { useCallback, useEffect, useMemo, useRef } from 'react';

import { abortPrefetches, prefetchFeedItem } from '../services/previewPrefetch';
import { ImagePrefetchCache } from '../services/imagePrefetchCache';
import { prefetchStoryVideo, type StoryVideoPrefetch, type TakeStoryVideo } from '../services/storyVideoPrefetch';
import { prefetchTikTok } from '../services/tiktokPrefetch';
import { reprioritizeTikTokPlayback } from '../services/tiktokPlayback';
import { useTikTokPreferences } from '../state/useTikTokPreferences';
import { getFeedItemProvider } from '../domain/feedItemProviderPresentation';
import { isNsfwLink } from '../domain/nsfw';
import { useFeatureUseCases } from '../state/featureUseCasesContext';
import { useNsfwPreferences } from '../state/nsfwPreferencesContext';
import type { FeedItem } from '../types';
import { usePluginPreferences } from '../state/pluginPreferencesContext';

export const REVIEW_PREVIEW_PREFETCH_COUNT = 10;
// Yield to the visible card, then start warming the next cards on the next task.
const PREFETCH_DELAY_MS = 0;

export function useReviewPreviewPrefetch({
  enabled,
  items,
  activeReviewIds,
}: {
  enabled: boolean;
  items: FeedItem[];
  activeReviewIds: number[];
}) {
  const { preview: previewUseCases } = useFeatureUseCases();
  const { nsfwMode } = useNsfwPreferences();
  const { playbackMode } = useTikTokPreferences();
  const { disabledPlugins } = usePluginPreferences();
  const prefetchedImageUrlsRef = useRef(new ImagePrefetchCache());
  const prefetchControllersRef = useRef<Map<string, AbortController>>(new Map());
  const tikTokPrefetchesRef = useRef<Map<number, { link: string; dispose: () => void }>>(new Map());
  const storyScope = useMemo(() => ({
    disabledPlugins, nsfwMode, previewUseCases,
    prefetches: new Map<number, StoryVideoPrefetch & { item: FeedItem }>(),
  }), [disabledPlugins, nsfwMode, previewUseCases]);
  const storyPrefetches = storyScope.prefetches;
  // Navigation may retain overlapping work, but a policy change invalidates it.
  useEffect(() => {
    const controllers = prefetchControllersRef.current;
    const images = prefetchedImageUrlsRef.current;
    return () => {
      abortPrefetches(controllers);
      images.clear();
      storyPrefetches.forEach(({ dispose }) => dispose());
      storyPrefetches.clear();
    };
  }, [disabledPlugins, nsfwMode, previewUseCases, storyPrefetches]);
  const itemsById = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);
  const current = enabled ? itemsById.get(activeReviewIds[0]) : undefined;
  const takeStoryVideo: TakeStoryVideo = useCallback((src: string) => {
    if (!current) return undefined;
    const entry = storyPrefetches.get(current.id);
    if (!entry || !matchesStory(current, entry.item)) return undefined;
    const video = entry.takeVideo(src);
    if (video) storyPrefetches.delete(current.id);
    return video;
  }, [current, storyPrefetches]);
  const nextItems = useMemo(() => {
    if (!enabled || activeReviewIds.length < 2) return [];
    if (!current) {
      return activeReviewIds.slice(1, REVIEW_PREVIEW_PREFETCH_COUNT + 1).flatMap((id) => itemsById.get(id) ?? []);
    }

    // Match selectAfterDelete: search the ranked, visible items in this round
    // before applying the prefetch budget. Warm both paths for rapid decisions.
    const active = new Set(activeReviewIds);
    const same: FeedItem[] = [];
    const other: FeedItem[] = [];
    for (const item of items) {
      if (item.id === current.id || !active.has(item.id)) continue;
      const candidates = item.feedId === current.feedId ? same : other;
      if (candidates.length < REVIEW_PREVIEW_PREFETCH_COUNT) candidates.push(item);
      if (Math.min(same.length, other.length) >= REVIEW_PREVIEW_PREFETCH_COUNT / 2) break;
    }
    const upcoming: FeedItem[] = [];
    for (let i = 0; i < Math.max(same.length, other.length); i++) {
      if (same[i]) upcoming.push(same[i]);
      if (other[i]) upcoming.push(other[i]);
    }
    return upcoming.slice(0, REVIEW_PREVIEW_PREFETCH_COUNT);
  }, [activeReviewIds, current, enabled, items, itemsById]);
  const nextTikToks = useMemo(() => playbackMode === 'preview' ? nextItems
    .filter((item) => getFeedItemProvider(item, disabledPlugins) === 'tiktok'
      && (nsfwMode === 'show' || !isNsfwLink(item.link))).slice(0, 2) : [],
  [disabledPlugins, nextItems, nsfwMode, playbackMode]);
  const nextStories = useMemo(() => {
    const stories = nextItems.filter((item) => getFeedItemProvider(item, storyScope.disabledPlugins) === 'instagram'
      && (storyScope.nsfwMode !== 'hide' || !isNsfwLink(item.link)));
    const first = stories[0];
    if (!first) return [];
    const second = stories.find((item) => item.link !== first.link && item.feedId !== first.feedId)
      ?? stories.find((item) => item.link !== first.link);
    return second ? [first, second] : [first];
  }, [nextItems, storyScope]);

  useEffect(() => {
    const prefetches = tikTokPrefetchesRef.current;
    const retained = new Map(nextTikToks.map((item) => [item.id, item.link]));
    if (playbackMode === 'preview' && current && getFeedItemProvider(current, disabledPlugins) === 'tiktok'
      && (nsfwMode === 'show' || !isNsfwLink(current.link))) retained.set(current.id, current.link);
    for (const item of nextTikToks) {
      const priority = nextItems.findIndex(({ id }) => id === item.id) + 1;
      reprioritizeTikTokPlayback(item.link, priority);
    }
    for (const [id, entry] of prefetches) {
      if (retained.get(id) === entry.link) continue;
      entry.dispose();
      prefetches.delete(id);
    }
    const timer = window.setTimeout(() => {
      for (const item of nextTikToks) {
        if (!prefetches.has(item.id)) {
          const priority = nextItems.findIndex(({ id }) => id === item.id) + 1;
          prefetches.set(item.id, { link: item.link, dispose: prefetchTikTok(item.link, priority) });
        }
      }
    }, PREFETCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [current, disabledPlugins, nextItems, nextTikToks, nsfwMode, playbackMode]);

  useEffect(() => () => {
    tikTokPrefetchesRef.current.forEach(({ dispose }) => dispose());
    tikTokPrefetchesRef.current.clear();
  }, []);

  useEffect(() => {
    const retained = new Map(nextStories.map((item) => [item.id, item]));
    // Keep an in-flight video alive while its card is visible so navigation
    // does not cancel the request just before the player needs it.
    if (current) retained.set(current.id, current);
    for (const [id, entry] of storyPrefetches) {
      const item = retained.get(id);
      if (item && matchesStory(item, entry.item)) continue;
      entry.dispose();
      storyPrefetches.delete(id);
    }
    if (nextStories.length === 0) return undefined;

    // Give the visible card a chance to start before speculative video loads.
    const timeoutId = window.setTimeout(() => {
      for (const item of nextStories) {
        if (storyPrefetches.has(item.id)) continue;
        const priority = nextItems.findIndex(({ id }) => id === item.id) + 1;
        const prefetch = prefetchStoryVideo(item, storyScope.previewUseCases, storyScope.nsfwMode, priority);
        if (prefetch) storyPrefetches.set(item.id, { item, ...prefetch });
      }
    }, PREFETCH_DELAY_MS);
    return () => window.clearTimeout(timeoutId);
  }, [current, nextItems, nextStories, storyPrefetches, storyScope]);

  useEffect(() => {
    if (!enabled) {
      prefetchedImageUrlsRef.current.clear();
      abortPrefetches(prefetchControllersRef.current);
      return undefined;
    }
    const retainedItems = current ? [current, ...nextItems] : nextItems;
    const retainedKeys = new Set(retainedItems.flatMap((item) => [
      `open-graph:${item.link}`,
      `liquipedia:${item.link}`,
    ]));
    // Reorder work that is already queued before cancellations release slots.
    nextItems.forEach((item, index) => {
      previewUseCases.reprioritizeRemotePreview?.(item.link, 'open-graph', index + 1);
      previewUseCases.reprioritizeRemotePreview?.(item.link, 'liquipedia', index + 1);
    });
    for (const [key, controller] of prefetchControllersRef.current) {
      if (retainedKeys.has(key)) continue;
      controller.abort();
      prefetchControllersRef.current.delete(key);
    }
    if (nextItems.length === 0) return undefined;

    // Let the current card enqueue its request first. The shared preview queue
    // then keeps prefetches bounded without delaying the item on screen.
    const timeoutId = window.setTimeout(() => {
      nextItems.forEach((item, index) => {
        prefetchFeedItem(
          item,
          previewUseCases,
          prefetchedImageUrlsRef.current,
          prefetchControllersRef.current,
          nsfwMode,
          disabledPlugins,
          index + 1,
        );
      });
    }, PREFETCH_DELAY_MS);

    return () => window.clearTimeout(timeoutId);
  }, [current, disabledPlugins, enabled, nextItems, nsfwMode, previewUseCases]);

  return {
    nextItems,
    takeStoryVideo: current && getFeedItemProvider(current, disabledPlugins) === 'instagram'
      ? takeStoryVideo
      : undefined,
  };
}

function matchesStory(a: FeedItem, b: FeedItem): boolean {
  return a.link === b.link && a.title === b.title && a.text === b.text;
}
