import { useTranslation } from 'react-i18next';

import { useInboxPreferences } from '../state/inboxPreferencesContext';
import { SettingsChoices } from './SettingsChoices';

export function InboxPicker() {
  const { t } = useTranslation();
  const { isInboxEnabled, setInboxEnabled } = useInboxPreferences();

  return (
    <SettingsChoices
      variant="reader"
      options={[
        { value: true, labelKey: 'settings.inboxEnabled' },
        { value: false, labelKey: 'settings.inboxDisabled' },
      ]}
      title={t('settings.inbox')}
      description={t('settings.inboxDescription')}
      value={isInboxEnabled}
      onSelect={setInboxEnabled}
    />
  );
}
