import { useMemo, type ReactNode } from 'react';

import { readStored, writeStored } from '../platform/storage';
import { FeedPriorityContext } from './feedPriorityContext';
import { usePersistentState } from './usePersistentState';

export const FEED_PRIORITIZATION_ENABLED_STORAGE_KEY = 'gkfeed.feedPrioritizationEnabled.v1';
export const AUTOMATIC_FEED_PRIORITIZATION_ENABLED_STORAGE_KEY = 'gkfeed.automaticFeedPrioritizationEnabled.v1';

export function FeedPriorityProvider({ children }: { children: ReactNode }) {
  const [isAutomaticEnabled, setAutomaticEnabled] = usePersistentState(readAutomaticEnabled, writeAutomaticEnabled);
  const value = useMemo(() => ({ isAutomaticEnabled, setAutomaticEnabled }), [isAutomaticEnabled, setAutomaticEnabled]);
  return <FeedPriorityContext value={value}>{children}</FeedPriorityContext>;
}

function readAutomaticEnabled(): boolean {
  // Apply the former shared preference until the user chooses a value.
  return (readStored(AUTOMATIC_FEED_PRIORITIZATION_ENABLED_STORAGE_KEY)
    ?? readStored(FEED_PRIORITIZATION_ENABLED_STORAGE_KEY)) !== 'false';
}

function writeAutomaticEnabled(isEnabled: boolean): void {
  writeStored(AUTOMATIC_FEED_PRIORITIZATION_ENABLED_STORAGE_KEY, String(isEnabled));
}
