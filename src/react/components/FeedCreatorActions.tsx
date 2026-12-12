import { useTranslation } from 'react-i18next';

import type { FeedCreatorSaveStatus } from './feedCreatorTypes';

export function FeedCreatorActions({
  saveStatus,
  saveErrorCode,
  isSaving,
  isAlreadyAdded,
  showSubmit,
}: {
  saveStatus: FeedCreatorSaveStatus;
  saveErrorCode?: string;
  isSaving: boolean;
  isAlreadyAdded: boolean;
  showSubmit: boolean;
}) {
  const { t } = useTranslation();

  return (
    <div className="creator__actions">
      <span
        className={`creator__status creator__status--${saveStatus}`}
        role={saveStatus === 'error' ? 'alert' : undefined}
        aria-live="polite"
      >
        {isAlreadyAdded ? t('creator.alreadyAdded') : getStatusMessage(saveStatus, t, saveErrorCode)}
      </span>
      {showSubmit && (
        <button className="ui-primary-button creator__submit" type="submit" disabled={isSaving || isAlreadyAdded}>
          {isSaving ? t('creator.savingButton') : t('creator.addButton')}
        </button>
      )}
    </div>
  );
}

function getStatusMessage(saveStatus: FeedCreatorSaveStatus, t: (key: string) => string, code?: string): string {
  if (saveStatus === 'saving') return t('creator.saving');
  if (saveStatus === 'success') return t('creator.saved');
  if (saveStatus === 'error') {
    return t(code === 'type_required' || code === 'detection_unavailable'
      ? 'creator.selectManualType'
      : 'creator.saveError');
  }
  return '';
}
