import { useTranslation } from 'react-i18next';

export type ReviewActionProps = {
  isDeleting: boolean;
  onKeep: () => void;
  onDelete: () => void;
};

type ReviewDecisionProps = ReviewActionProps & { compact?: boolean };

export function ReaderReviewActions({
  compact = false,
  ...actions
}: ReviewDecisionProps) {
  const { t } = useTranslation();

  return (
    <div
      className={compact ? 'reader__actions reader__actions--compact' : 'reader__actions'}
      aria-label={t('reader.itemActions')}
    >
      <ReviewDecisionButtons compact={compact} {...actions} />
    </div>
  );
}

export function ReviewDecisionButtons({
  compact = false,
  isDeleting,
  onKeep,
  onDelete,
}: ReviewDecisionProps) {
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
        <span aria-hidden="true">✓</span>{compact ? null : ` ${t('reader.keep')}`}
      </button>
      <button
        type="button"
        className={compact ? 'reader__mobile-delete' : 'ui-button--danger'}
        aria-label={compact ? (isDeleting ? t('reader.deletingItem') : t('reader.deleteItem')) : undefined}
        onClick={onDelete}
        disabled={isDeleting}
      >
        <span aria-hidden="true">×</span>{compact ? null : ` ${isDeleting ? t('reader.deleting') : t('reader.delete')}`}
      </button>
    </>
  );
}
