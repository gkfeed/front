import { useTranslation } from 'react-i18next';

export type ReviewActionProps = {
  isDeleting: boolean;
  onKeep: () => void;
  onDelete: () => void;
};

export function ReaderReviewActions({
  isDeleting,
  onKeep,
  onDelete,
}: ReviewActionProps) {
  const { t } = useTranslation();

  return (
    <div
      className="reader__actions"
      aria-label={t('reader.itemActions')}
    >
      <ReviewDecisionButtons isDeleting={isDeleting} onKeep={onKeep} onDelete={onDelete} />
    </div>
  );
}

export function ReviewDecisionButtons({
  compact = false,
  isDeleting,
  onKeep,
  onDelete,
}: ReviewActionProps & { compact?: boolean }) {
  const { t } = useTranslation();

  return (
    <>
      <button
        type="button"
        className={compact ? 'reader__mobile-keep' : 'reader__keep'}
        aria-label={compact ? t('reader.keepItem') : undefined}
        onClick={onKeep}
        disabled={isDeleting}
      >
        {compact ? <span aria-hidden="true">✓</span> : (
          <>
            <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12l4 4L19 6" />
            </svg>
            {t('reader.keep')}
          </>
        )}
      </button>
      <button
        type="button"
        className={compact ? 'reader__mobile-delete' : 'ui-button--danger'}
        aria-label={compact ? (isDeleting ? t('reader.deletingItem') : t('reader.deleteItem')) : undefined}
        onClick={onDelete}
        disabled={isDeleting}
      >
        {compact ? <span aria-hidden="true">×</span> : (
          <>
            <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 6l12 12M6 18L18 6" />
            </svg>
            {isDeleting ? t('reader.deleting') : t('reader.delete')}
          </>
        )}
      </button>
    </>
  );
}
