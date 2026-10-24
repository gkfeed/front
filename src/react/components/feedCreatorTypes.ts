import type { FeedCreatorFieldConfig } from '../domain/feedCreator';
import type { FeedInput } from '../types';

export type FeedCreatorSaveStatus = 'idle' | 'saving' | 'success' | 'error';

export type FeedCreatorModel = {
  feed: FeedInput;
  hasChosenPreset: boolean;
  fields: readonly FeedCreatorFieldConfig[];
  submitted: boolean;
  saveStatus: FeedCreatorSaveStatus;
  saveErrorCode?: string;
  isSaving: boolean;
  isAlreadyAdded: boolean;
  isFeedFieldValid: (field: keyof FeedInput) => boolean;
  applyPreset: (preset: FeedInput) => void;
  updateFeed: (field: keyof FeedInput, value: string) => void;
  submitFeed: () => Promise<void>;
};
