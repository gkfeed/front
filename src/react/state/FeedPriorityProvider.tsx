import { useCallback, useMemo, useState, type ReactNode } from 'react';

import { readStored, readStoredJson, writeStored } from '../platform/storage';
import { changeFeedPriority, FEED_PRIORITIES_STORAGE_KEY, parseFeedPriorities } from './feedPriority';
import { FeedPriorityContext } from './feedPriorityContext';
import { usePersistentState } from './usePersistentState';

export const FEED_PRIORITIZATION_ENABLED_STORAGE_KEY = 'gkfeed.feedPrioritizationEnabled.v1';
export const MANUAL_FEED_PRIORITIZATION_ENABLED_STORAGE_KEY = 'gkfeed.manualFeedPrioritizationEnabled.v1';
export const AUTOMATIC_FEED_PRIORITIZATION_ENABLED_STORAGE_KEY = 'gkfeed.automaticFeedPrioritizationEnabled.v1';

const manualPreference = enabledPreference(MANUAL_FEED_PRIORITIZATION_ENABLED_STORAGE_KEY);
const automaticPreference = enabledPreference(AUTOMATIC_FEED_PRIORITIZATION_ENABLED_STORAGE_KEY);

export function FeedPriorityProvider({ children }: { children: ReactNode }) {
  const [isManualEnabled, setManualEnabled] = usePersistentState(manualPreference.read, manualPreference.write);
  const [isAutomaticEnabled, setAutomaticEnabled] = usePersistentState(automaticPreference.read, automaticPreference.write);
  const [priorities, setPriorities] = useState(() => parseFeedPriorities(readStoredJson(FEED_PRIORITIES_STORAGE_KEY)));

  const changePriority = useCallback((feedId: number, delta: -1 | 1) => {
    setPriorities((current) => {
      const next = changeFeedPriority(current, feedId, delta);
      writeStored(FEED_PRIORITIES_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const value = useMemo(() => ({
    isManualEnabled,
    isAutomaticEnabled,
    priorities,
    changePriority,
    setManualEnabled,
    setAutomaticEnabled,
  }), [changePriority, isAutomaticEnabled, isManualEnabled, priorities, setAutomaticEnabled, setManualEnabled]);
  return <FeedPriorityContext value={value}>{children}</FeedPriorityContext>;
}

function enabledPreference(storageKey: string) {
  return {
    // Apply the former shared preference until the user chooses separate values.
    read: () => (readStored(storageKey) ?? readStored(FEED_PRIORITIZATION_ENABLED_STORAGE_KEY)) !== 'false',
    write: (isEnabled: boolean) => { writeStored(storageKey, String(isEnabled)); },
  };
}
