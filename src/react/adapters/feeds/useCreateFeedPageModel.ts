import { useEffect, useRef, useState } from 'react';

import {
  FEED_CREATION_TYPE_OPTIONS,
  EMPTY_FEED,
  FEED_CREATOR_FIELDS,
  getFixedFeedUrl,
  inferFeedTitleFromUrl,
  instagramProfileTitle,
  isFeedFieldValid,
} from '../../domain/feedCreator';
import {
  getFeedSubscriptionPresetType,
  type FeedSubscriptionPresetType,
} from '../../domain/feedSubscriptionPresets';
import { isInboxFeed } from '../../domain/inbox';
import { getFeedTypeSuggestion } from '../../services/feedTypeSuggestion';
import { getOpenGraphPreview } from '../../services/openGraph';
import { useAuth } from '../../state/useAuth';
import { useFeatureUseCases } from '../../state/featureUseCasesContext';
import type { FeedInput } from '../../types';
import { getObjectProperty } from '../../unknownObject';

type FeedCreatorSaveStatus = 'idle' | 'saving' | 'success' | 'error';

export function useCreateFeedPageModel(
  addedPresets: ReadonlySet<FeedSubscriptionPresetType>,
  markPresetAdded: (type: FeedSubscriptionPresetType) => void,
) {
  const { user } = useAuth();
  const { feeds } = useFeatureUseCases();
  const [draft, setDraft] = useState<FeedInput>(EMPTY_FEED);
  const [suggestedType, setSuggestedType] = useState('');
  const [suggestedTitle, setSuggestedTitle] = useState<string | null>(null);
  const feed = { ...draft, type: draft.type || suggestedType, title: draft.title || suggestedTitle || '' };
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
  // An Inbox has nothing to configure: the API sets its title and it has no source.
  const fields = isInboxFeed(feed) ? [] : fixedUrl
    ? FEED_CREATOR_FIELDS.map((field) => field.id === 'url' ? { ...field, readOnly: true } : field)
    : FEED_CREATOR_FIELDS;
  const isValid = fields.every((field) => isFeedFieldValid(formFeed, field.id));
  const presetType = getFeedSubscriptionPresetType(feed);
  const isAlreadyAdded = presetType !== null && addedPresets.has(presetType);

  useEffect(() => {
    if (draft.type || isSaving || !isFeedFieldValid(draft, 'url')) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const { type, confidence } = await getFeedTypeSuggestion(draft.url.trim(), draft.title, controller.signal);
        if (!controller.signal.aborted && confidence >= 0.35 && !getFixedFeedUrl(type)
          && FEED_CREATION_TYPE_OPTIONS.some((option) => option.value === type)) {
          setSuggestedType(type);
        }
      } catch {
        // The v2 API can still resolve an omitted type on submission.
      }
    }, 500);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [draft, isSaving]);

  useEffect(() => {
    if (getFixedFeedUrl(draft.type) || draft.title || suggestedTitle !== null || isSaving || !isFeedFieldValid(draft, 'url')) return;
    const url = new URL(draft.url.trim());
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      const title = instagramProfileTitle(url)
        ?? await getOpenGraphPreview(draft.url.trim(), controller.signal)
          .then((preview) => preview.title?.trim())
          .catch(() => null);
      if (!controller.signal.aborted) setSuggestedTitle(title || inferFeedTitleFromUrl(url));
    }, 500);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [draft, suggestedTitle, isSaving]);

  function applyPreset(preset: FeedInput) {
    setHasChosenPreset(true);
    setSaveStatus('idle');
    appliedPreset.current = preset;
    generatedTitle.current = preset.title;
    setSuggestedType('');
    setSuggestedTitle(null);
    setDraft(preset);
  }

  function updateFeed(field: keyof FeedInput, value: string) {
    setSaveStatus('idle');
    const previousPreset = appliedPreset.current;
    if (field === 'title') {
      generatedTitle.current = null;
      // An explicitly cleared title stays empty until the URL changes.
      setSuggestedTitle('');
    }
    if (field === 'type' && getFixedFeedUrl(value)) setSuggestedTitle(null);
    if (field === 'url') {
      setSuggestedTitle(null);
      appliedPreset.current = null;
    }
    const clearGeneratedTitle = field === 'url'
      && generatedTitle.current !== null
      && feed.title === generatedTitle.current;
    if (clearGeneratedTitle) generatedTitle.current = null;
    setSuggestedType('');
    setDraft((current) => ({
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
      setSuggestedType('');
      setSuggestedTitle(null);
      setDraft(EMPTY_FEED);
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
