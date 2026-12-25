import { useMemo, type ReactNode } from 'react';

import { readStored, writeStored } from '../platform/storage';
import { InboxPreferencesContext } from './inboxPreferencesContext';
import { usePersistentState } from './usePersistentState';

export const INBOX_ENABLED_STORAGE_KEY = 'gkfeed.inboxEnabled.v1';

export function InboxPreferencesProvider({ children }: { children: ReactNode }) {
  const [isInboxEnabled, setInboxEnabled] = usePersistentState(readInboxEnabled, writeInboxEnabled);
  const value = useMemo(() => ({ isInboxEnabled, setInboxEnabled }), [isInboxEnabled, setInboxEnabled]);
  return <InboxPreferencesContext value={value}>{children}</InboxPreferencesContext>;
}

function readInboxEnabled(): boolean {
  return readStored(INBOX_ENABLED_STORAGE_KEY) !== 'false';
}

function writeInboxEnabled(enabled: boolean): void {
  writeStored(INBOX_ENABLED_STORAGE_KEY, String(enabled));
}
