import { useCallback, useState } from 'react';

/** Keeps a preference in memory even when `write` cannot reach storage. `write` must be stable. */
export function usePersistentState<T>(read: () => T, write: (value: T) => void) {
  const [value, setValue] = useState(read);
  const save = useCallback((next: T) => {
    setValue(next);
    write(next);
  }, [write]);
  return [value, save] as const;
}
