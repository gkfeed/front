import { writeStored } from './platform/storage';

export const themes = [
  { value: 'latte', colorScheme: 'light', browserColor: '#eff1f5' },
  { value: 'mocha', colorScheme: 'dark', browserColor: '#1e1e2e' },
] as const;

export type Theme = (typeof themes)[number]['value'];

export function getInitialTheme(): Theme {
  return document.documentElement.dataset.theme === 'latte' ? 'latte' : 'mocha';
}

export function applyTheme(theme: Theme) {
  const definition = themes.find((candidate) => candidate.value === theme)!;
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = definition.colorScheme;
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    ?.setAttribute('content', definition.browserColor);
}

export function saveTheme(theme: Theme) {
  applyTheme(theme);
  writeStored('gkfeed.theme', theme);
}
