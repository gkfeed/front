import { useTranslation } from 'react-i18next';

import { useFeedPriority } from '../state/feedPriorityContext';
import { SettingSwitch } from './SettingSwitch';

export function FeedPriorityPicker() {
  const { t } = useTranslation();
  const { isAutomaticEnabled, setAutomaticEnabled } = useFeedPriority();

  return (
    <SettingSwitch
      title={t('settings.automaticFeedPrioritization')}
      description={t('settings.automaticFeedPrioritizationDescription')}
      value={isAutomaticEnabled}
      onSelect={setAutomaticEnabled}
    />
  );
}
