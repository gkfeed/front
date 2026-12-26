import { useCallback, useState } from 'react';

import { getInitialTheme, saveTheme, type Theme } from '../theme';

export function useThemePreference() {
  const [selectedTheme, setSelectedTheme] = useState(getInitialTheme);

  const selectTheme = useCallback((nextTheme: Theme) => {
    setSelectedTheme(nextTheme);
    saveTheme(nextTheme);
  }, []);

  return { theme: selectedTheme, selectTheme };
}
