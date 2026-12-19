import { useRef, useState } from 'react';

import {
  EMPTY_FEED,
  FEED_CREATOR_FIELDS,
  getFixedFeedUrl,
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
  const [hasChosenPreset, setHasChosenPreset] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [saveStatus, setSaveStatus] = useState<FeedCreatorSaveStatus>('idle');
  const [saveErrorCode, setSaveErrorCode] = useState<string>();
  const generatedTitle = useRef<string | null>(null);
  const appliedPreset = useRef<FeedInput | null>(null);
  const submitting = useRef(false);
  const isSaving = saveStatus === 'saving';
  const fixedUrl = getFixedFeedUrl(feed.type);
  const formFeed = fixedUrl ? { ...feed, url: fixedUrl } : feed;
  const fields = fixedUrl
    ? FEED_CREATOR_FIELDS.map((field) => field.id === 'url' ? { ...field, readOnly: true } : field)
    : FEED_CREATOR_FIELDS;
  const isValid = fields.every((field) => isFeedFieldValid(formFeed, field.id));
  const presetType = getFeedSubscriptionPresetType(feed);
  const isAlreadyAdded = presetType !== null && addedPresets.has(presetType);

  function applyPreset(preset: FeedInput) {
    setHasChosenPreset(true);
    setSaveStatus('idle');
    appliedPreset.current = preset;
    generatedTitle.current = preset.title;
    setFeed(preset);
  }

  function updateFeed(field: keyof FeedInput, value: string) {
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
      await feeds.saveFeed(formFeed, user);
      if (presetType) markPresetAdded(presetType);
      setFeed(EMPTY_FEED);
      setHasChosenPreset(false);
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
    feed: formFeed,
    hasChosenPreset,
    fields,
    submitted,
    saveStatus,
    saveErrorCode,
    isSaving,
    isAlreadyAdded,
    isFeedFieldValid: (field: keyof FeedInput) => isFeedFieldValid(formFeed, field),
    applyPreset,
    updateFeed,
    submitFeed,
  };
}
