import { useEffect, useRef, useState } from 'react';

import { EPIC_FREE_GAMES_FEED } from '../../../../shared/feedTypes';
import {
  EMPTY_FEED,
  getEpicFreeGamesFeed,
  getFeedCreatorFields,
  getSteamWishlistFeed,
  isFeedFieldValid,
  isValidFeedUrl,
  type FeedTypeDetectionStatus,
} from '../../domain/feedCreator';
import {
  getFeedSubscriptionPresetType,
  type FeedSubscriptionPresetType,
} from '../../domain/feedSubscriptionPresets';
import { useAuth } from '../../state/useAuth';
import { useFeatureUseCases } from '../../state/useFeatureUseCases';
import type { FeedInput } from '../../types';

export type FeedCreatorSaveStatus = 'idle' | 'saving' | 'success' | 'error';
const DETECTION_DELAY_MS = 500;

export function useCreateFeedPageModel(
  addedPresets: ReadonlySet<FeedSubscriptionPresetType>,
  markPresetAdded: (type: FeedSubscriptionPresetType) => void,
) {
  const { user } = useAuth();
  const { feeds } = useFeatureUseCases();
  const [feed, setFeed] = useState<FeedInput>(EMPTY_FEED);
  const [presetSelection, setPresetSelection] = useState<'fixed' | 'needs-url' | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [saveStatus, setSaveStatus] = useState<FeedCreatorSaveStatus>('idle');
  const [detectionStatus, setDetectionStatus] = useState<FeedTypeDetectionStatus>({ state: 'idle' });
  const generatedTitle = useRef<string | null>(null);
  const manualTypeUrl = useRef<string | null>(null);
  const appliedPreset = useRef<FeedInput | null>(null);
  const latestUrl = useRef(feed.url.trim());
  const submitting = useRef(false);
  const isSaving = saveStatus === 'saving';
  const needsPresetUrl = presetSelection === 'needs-url';
  const fields = needsPresetUrl
    ? getFeedCreatorFields('extended').filter((field) => field.id !== 'type')
    : getFeedCreatorFields('extended');
  const isValid = fields.every((field) => isFeedFieldValid(feed, field.id));
  const presetType = getFeedSubscriptionPresetType(feed);
  const isAlreadyAdded = presetType !== null && addedPresets.has(presetType);

  function applyPreset(preset: FeedInput, title = preset.title) {
    setPresetSelection(preset.url ? 'fixed' : 'needs-url');
    setSaveStatus('idle');
    setDetectionStatus({ state: 'idle' });
    appliedPreset.current = preset;
    generatedTitle.current = title === preset.title ? title : null;
    latestUrl.current = preset.url;
    manualTypeUrl.current = preset.url;
    setFeed({ ...preset, title });
  }

  function updateFeed(field: keyof FeedInput, value: string) {
    if (field === 'url' && needsPresetUrl) {
      latestUrl.current = value.trim();
      setSaveStatus('idle');
      setFeed((current) => ({ ...current, url: value }));
      return;
    }

    const preset = field === 'url'
      ? getEpicFreeGamesFeed(value) ?? getSteamWishlistFeed(value)
      : field === 'type' && value === EPIC_FREE_GAMES_FEED.type ? EPIC_FREE_GAMES_FEED : null;
    if (preset) {
      const needsTitle = !feed.title.trim() || feed.title === generatedTitle.current;
      applyPreset(preset, needsTitle ? preset.title : feed.title);
      return;
    }

    setSaveStatus('idle');
    if (field === 'url' || field === 'type') setDetectionStatus({ state: 'idle' });
    const previousPreset = appliedPreset.current;
    if (field === 'title') generatedTitle.current = null;
    if (field === 'type') manualTypeUrl.current = latestUrl.current;
    if (field === 'url') {
      latestUrl.current = value.trim();
      manualTypeUrl.current = null;
      appliedPreset.current = null;
    }
    const clearGeneratedTitle = field === 'url'
      && generatedTitle.current !== null
      && feed.title === generatedTitle.current;
    if (clearGeneratedTitle) generatedTitle.current = null;
    setFeed((current) => ({
      ...current,
      [field]: value,
      ...(field === 'url' && current.type === previousPreset?.type ? { type: EMPTY_FEED.type } : {}),
      ...(clearGeneratedTitle ? { title: '' } : {}),
    }));
  }

  useEffect(() => {
    const url = feed.url.trim();
    if (needsPresetUrl || !isValidFeedUrl(url) || appliedPreset.current?.url === url) return;
    const controller = new AbortController();
    const title = feed.title.trim();
    const canApplySuggestion = () => !controller.signal.aborted
      && latestUrl.current === url
      && appliedPreset.current?.url !== url;
    const timeoutId = window.setTimeout(() => {
      if (!canApplySuggestion()) return;
      if (manualTypeUrl.current !== url) {
        setDetectionStatus({ state: 'detecting' });
        void feeds.suggestFeedType(url, title, controller.signal).then((suggestion) => {
          if (!canApplySuggestion() || manualTypeUrl.current === url) return;
          if (suggestion.confidence < 0.35 || suggestion.type === EPIC_FREE_GAMES_FEED.type) {
            setDetectionStatus({ state: 'uncertain' });
            return;
          }
          setFeed((current) => ({ ...current, type: suggestion.type }));
          setDetectionStatus({ state: 'success', confidence: suggestion.confidence });
        }).catch(() => {
          if (canApplySuggestion() && manualTypeUrl.current !== url) {
            setDetectionStatus({ state: 'error' });
          }
        });
      }

      void feeds.suggestFeedTitle(url, controller.signal).then((suggestedTitle) => {
        if (!suggestedTitle || !canApplySuggestion()) return;
        setFeed((current) => {
          if (current.title.trim() && current.title !== generatedTitle.current) return current;
          generatedTitle.current = suggestedTitle;
          return { ...current, title: suggestedTitle };
        });
      }).catch(() => undefined);
    }, DETECTION_DELAY_MS);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  // Title changes must not restart URL detection or metadata loading.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feed.url, feeds, needsPresetUrl]);

  async function submitFeed() {
    setSubmitted(true);
    if (!isValid || isAlreadyAdded || submitting.current) return;

    submitting.current = true;
    setSaveStatus('saving');
    try {
      if (presetType) {
        const existingFeeds = await feeds.loadFeeds(user);
        if (existingFeeds.some((existing) => getFeedSubscriptionPresetType(existing) === presetType)) {
          markPresetAdded(presetType);
          setSaveStatus('idle');
          return;
        }
      }

      await feeds.saveFeed(feed, 'extended', user);
      if (presetType) markPresetAdded(presetType);
      setFeed(EMPTY_FEED);
      setPresetSelection(null);
      appliedPreset.current = null;
      generatedTitle.current = null;
      manualTypeUrl.current = null;
      latestUrl.current = '';
      setSubmitted(false);
      setSaveStatus('success');
    } catch {
      setSaveStatus('error');
    } finally {
      submitting.current = false;
    }
  }

  return {
    feed,
    hasChosenPreset: presetSelection !== null,
    fields,
    submitted,
    saveStatus,
    detectionStatus,
    isSaving,
    isAlreadyAdded,
    isFeedFieldValid: (field: keyof FeedInput) => isFeedFieldValid(feed, field),
    applyPreset,
    updateFeed,
    submitFeed,
  };
}
