import { usePluginSettings } from './pluginSettingsContext';

export function useTikTokPreferences() {
  const { values } = usePluginSettings('tiktok');
  return {
    playbackMode: values.playbackMode === 'preview' ? 'preview' : 'embed',
    hideTikTokItems: values.hideItems === true,
  } as const;
}
