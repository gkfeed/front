import { useRef, useState } from 'react';

import { EPIC_FREE_GAMES_FEED } from '../../../../shared/feedTypes';
import {
  EMPTY_FEED,
  FEED_CREATOR_FIELDS,
  getEpicFreeGamesFeed,
  getSoundCloudProfileName,
  getSteamWishlistFeed,
  isFeedFieldValid,
} from '../../domain/feedCreator';
import {
  getFeedSubscriptionPresetType,
  type FeedSubscriptionPresetType,
} from '../../domain/feedSubscriptionPresets';
import { useAuth } from '../../state/useAuth';
import { useFeatureUseCases } from '../../state/useFeatureUseCases';
import type { FeedInput } from '../../types';
import { getObjectProperty } from '../../unknownObject';

type FeedCreatorSaveStatus = 'idle' | 'saving' | 'success' | 'error';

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
  const [saveErrorCode, setSaveErrorCode] = useState<string>();
  const generatedTitle = useRef<string | null>(null);
  const appliedPreset = useRef<FeedInput | null>(null);
  const submitting = useRef(false);
  const isSaving = saveStatus === 'saving';
  const needsPresetUrl = presetSelection === 'needs-url';
  const fields = needsPresetUrl
    ? FEED_CREATOR_FIELDS.filter((field) => field.id !== 'type')
    : FEED_CREATOR_FIELDS;
  const isValid = fields.every((field) => isFeedFieldValid(feed, field.id));
  const presetType = getFeedSubscriptionPresetType(feed);
  const isAlreadyAdded = presetType !== null && addedPresets.has(presetType);

  function applyPreset(preset: FeedInput, title = preset.title) {
    setPresetSelection(preset.url ? 'fixed' : 'needs-url');
    setSaveStatus('idle');
    appliedPreset.current = preset;
    generatedTitle.current = title === preset.title ? title : null;
    setFeed({ ...preset, title });
  }

  function updateFeed(field: keyof FeedInput, value: string) {
    if (field === 'url' && needsPresetUrl) {
      setSaveStatus('idle');
      setFeed((current) => ({ ...current, url: value }));
      return;
    }

    const canInferType = !feed.type || feed.type === appliedPreset.current?.type;
    const soundCloud = field === 'url' && canInferType ? getSoundCloudProfileName(value) : null;
    const preset = field === 'url' && canInferType
      ? getEpicFreeGamesFeed(value) ?? getSteamWishlistFeed(value)
        ?? (soundCloud ? { type: 'soundcloud', url: value, title: soundCloud } : null)
      : field === 'type' && value === EPIC_FREE_GAMES_FEED.type ? EPIC_FREE_GAMES_FEED : null;
    if (preset) {
      const needsTitle = !feed.title.trim() || feed.title === generatedTitle.current;
      applyPreset(preset, needsTitle ? preset.title : feed.title);
      return;
    }

    setSaveStatus('idle');
    const previousPreset = appliedPreset.current;
    if (field === 'title') generatedTitle.current = null;
    if (field === 'url') {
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

  async function submitFeed() {
    setSubmitted(true);
    if (!isValid || isAlreadyAdded || submitting.current) return;

    submitting.current = true;
    setSaveErrorCode(undefined);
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

      await feeds.saveFeed(feed, user);
      if (presetType) markPresetAdded(presetType);
      setFeed(EMPTY_FEED);
      setPresetSelection(null);
      appliedPreset.current = null;
      generatedTitle.current = null;
      setSubmitted(false);
      setSaveStatus('success');
    } catch (error) {
      const code = getObjectProperty(error, 'code');
      setSaveErrorCode(typeof code === 'string' ? code : undefined);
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
    saveErrorCode,
    isSaving,
    isAlreadyAdded,
    isFeedFieldValid: (field: keyof FeedInput) => isFeedFieldValid(feed, field),
    applyPreset,
    updateFeed,
    submitFeed,
  };
}
