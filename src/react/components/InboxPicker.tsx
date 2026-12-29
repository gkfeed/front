import { useTranslation } from 'react-i18next';

import { useInboxPreferences } from '../state/inboxPreferencesContext';
import { SettingSwitch } from './SettingSwitch';

export function InboxPicker() {
  const { t } = useTranslation();
  const { isInboxEnabled, setInboxEnabled } = useInboxPreferences();

  return (
    <SettingSwitch
      title={t('settings.inbox')}
      description={t('settings.inboxDescription')}
      value={isInboxEnabled}
      onSelect={setInboxEnabled}
    />
  );
}
