import { useTranslation } from 'react-i18next';

import { useNsfwPreferences } from '../state/nsfwPreferencesContext';
import { SettingsChoices } from './SettingsChoices';

export function NsfwPicker() {
  const { t } = useTranslation();
  const { nsfwMode, setNsfwMode } = useNsfwPreferences();
  const description = t('settings.nsfwDescription');

  return (
    <SettingsChoices
      title={t('settings.adultContent')}
      description={description}
      groupLabel={description}
      variant="nsfw"
      options={[
        { value: 'show', labelKey: 'settings.show' },
        { value: 'blur', labelKey: 'settings.blur' },
        { value: 'hide', labelKey: 'settings.hide' },
      ]}
      value={nsfwMode}
      onSelect={setNsfwMode}
    />
  );
}
