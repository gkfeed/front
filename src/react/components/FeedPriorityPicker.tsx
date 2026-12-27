import { useTranslation } from 'react-i18next';

import { useFeedPriority } from '../state/feedPriorityContext';
import { SettingSwitch } from './SettingSwitch';

export function FeedPriorityPicker() {
  const { t } = useTranslation();
  const {
    isManualEnabled,
    isAutomaticEnabled,
    setManualEnabled,
    setAutomaticEnabled,
  } = useFeedPriority();

  return (
    <>
      <SettingSwitch
        title={t('settings.manualFeedPrioritization')}
        description={t('settings.manualFeedPrioritizationDescription')}
        value={isManualEnabled}
        onSelect={setManualEnabled}
      />
      <SettingSwitch
        title={t('settings.automaticFeedPrioritization')}
        description={t('settings.automaticFeedPrioritizationDescription')}
        value={isAutomaticEnabled}
        onSelect={setAutomaticEnabled}
      />
    </>
  );
}
