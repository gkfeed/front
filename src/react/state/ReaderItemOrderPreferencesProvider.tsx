import { useMemo, type ReactNode } from 'react';

import { readStored, writeStored } from '../platform/storage';
import type { ReaderItemOrder } from './readerItemOrder';
import { ReaderItemOrderPreferencesContext } from './readerItemOrderPreferencesContext';
import { usePersistentState } from './usePersistentState';

const STORAGE_KEY = 'gkfeed.readerItemOrder';

export function ReaderItemOrderPreferencesProvider({ children }: { children: ReactNode }) {
  const [itemOrder, setItemOrder] = usePersistentState(readItemOrder, writeItemOrder);
  const value = useMemo(() => ({ itemOrder, setItemOrder }), [itemOrder, setItemOrder]);
  return <ReaderItemOrderPreferencesContext value={value}>{children}</ReaderItemOrderPreferencesContext>;
}

function readItemOrder(): ReaderItemOrder {
  return readStored(STORAGE_KEY) === 'asc' ? 'asc' : 'desc';
}

function writeItemOrder(order: ReaderItemOrder): void {
  writeStored(STORAGE_KEY, order);
}
