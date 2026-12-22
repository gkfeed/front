import { useMemo, type ReactNode } from 'react';

import { readStored, removeStored, writeStored } from '../platform/storage';
import { NsfwPreferencesContext, type NsfwMode } from './nsfwPreferencesContext';
import { usePersistentState } from './usePersistentState';

const NSFW_MODE_STORAGE_KEY = 'gkfeed.nsfwMode';
const LEGACY_NSFW_BLUR_STORAGE_KEY = 'gkfeed.blurNsfw';

export function NsfwPreferencesProvider({ children }: { children: ReactNode }) {
  const [nsfwMode, setNsfwMode] = usePersistentState(readNsfwMode, writeNsfwMode);
  const value = useMemo(() => ({ nsfwMode, setNsfwMode }), [nsfwMode, setNsfwMode]);
  return <NsfwPreferencesContext value={value}>{children}</NsfwPreferencesContext>;
}

function readNsfwMode(): NsfwMode {
  const savedMode = readStored(NSFW_MODE_STORAGE_KEY);
  if (savedMode === 'show' || savedMode === 'blur' || savedMode === 'hide') return savedMode;
  return readStored(LEGACY_NSFW_BLUR_STORAGE_KEY) === 'false' ? 'show' : 'blur';
}

function writeNsfwMode(mode: NsfwMode): void {
  if (writeStored(NSFW_MODE_STORAGE_KEY, mode)) removeStored(LEGACY_NSFW_BLUR_STORAGE_KEY);
}
