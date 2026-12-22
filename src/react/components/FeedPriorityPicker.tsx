import { useTranslation } from 'react-i18next';

import { useFeedPriority } from '../state/feedPriorityContext';
import { SettingsChoices } from './SettingsChoices';

const priorityOptions = [
  { value: true, labelKey: 'settings.enabled' },
  { value: false, labelKey: 'settings.disabled' },
] as const;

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
      <SettingsChoices
        variant="reader"
        options={priorityOptions}
        title={t('settings.manualFeedPrioritization')}
        description={t('settings.manualFeedPrioritizationDescription')}
        value={isManualEnabled}
        onSelect={setManualEnabled}
      />
      <SettingsChoices
        variant="reader"
        options={priorityOptions}
        title={t('settings.automaticFeedPrioritization')}
        description={t('settings.automaticFeedPrioritizationDescription')}
        value={isAutomaticEnabled}
        onSelect={setAutomaticEnabled}
      />
    </>
  );
}
