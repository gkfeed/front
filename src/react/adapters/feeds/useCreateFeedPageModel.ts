import { useState } from 'react';

import { EMPTY_FEED, FEED_CREATOR_FIELDS, isFeedFieldValid } from '../../domain/feedCreator';
import { useAuth } from '../../state/useAuth';
import { useFeatureUseCases } from '../../state/useFeatureUseCases';
import type { FeedInput } from '../../types';
import { getObjectProperty } from '../../unknownObject';

type FeedCreatorSaveStatus = 'idle' | 'saving' | 'success' | 'error';

export function useCreateFeedPageModel() {
  const { user } = useAuth();
  const { feeds } = useFeatureUseCases();
  const [feed, setFeed] = useState<FeedInput>(EMPTY_FEED);
  const [submitted, setSubmitted] = useState(false);
  const [saveErrorCode, setSaveErrorCode] = useState<string>();
  const [saveStatus, setSaveStatus] = useState<FeedCreatorSaveStatus>('idle');
  const isSaving = saveStatus === 'saving';
  const fields = FEED_CREATOR_FIELDS;
  const isValid = fields.every((field) => isFeedFieldValid(feed, field.id));

  function updateFeed(field: keyof FeedInput, value: string) {
    setFeed((current) => ({ ...current, [field]: value }));
    setSaveStatus('idle');
  }

  async function submitFeed() {
    setSubmitted(true);
    if (!isValid || isSaving) return;

    setSaveErrorCode(undefined);
    setSaveStatus('saving');
    try {
      await feeds.saveFeed(feed, user);
      setFeed(EMPTY_FEED);
      setSubmitted(false);
      setSaveStatus('success');
    } catch (error) {
      const code = getObjectProperty(error, 'code');
      setSaveErrorCode(typeof code === 'string' ? code : undefined);
      setSaveStatus('error');
    }
  }

  return {
    feed,
    fields,
    submitted,
    saveStatus,
    saveErrorCode,
    isSaving,
    isFeedFieldValid: (field: keyof FeedInput) => isFeedFieldValid(feed, field),
    updateFeed,
    submitFeed,
  };
}
