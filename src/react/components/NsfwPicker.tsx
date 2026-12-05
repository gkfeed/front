import { useTranslation } from 'react-i18next';

import { useNsfwPreferences } from '../state/nsfwPreferencesContext';
import { SettingsChoices } from './SettingsChoices';

export function NsfwPicker() {
  const { t } = useTranslation();
  const { nsfwMode, setNsfwMode } = useNsfwPreferences();
  const description = t('settings.nsfwDescription');

  return (
    <SettingsChoices
      title={t('settings.content')}
      description={description}
      groupLabel={description}
      variant="nsfw"
      options={[
        { value: 'show', labelKey: 'settings.show', icon: '○' },
        { value: 'blur', labelKey: 'settings.blur', icon: '◉' },
        { value: 'hide', labelKey: 'settings.hide', icon: '⊘' },
      ]}
      value={nsfwMode}
      onSelect={setNsfwMode}
    />
  );
}
