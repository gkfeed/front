import { useCallback } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';

import '../../styles/feeds.css';
import { FeedCard } from '../components/FeedCard';
import { InboxDetails } from '../components/InboxDetails';
import { isInboxFeed } from '../domain/inbox';
import {
  useFeedPageModel,
  type FeedDeleteStatus,
} from '../adapters/feeds/useFeedPageModel';

export function FeedPage() {
  const { id } = useParams();
  return <FeedPageForId key={id} id={id} />;
}

function FeedPageForId({ id }: { id: string | undefined }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const handleDeleted = useCallback(() => navigate('/'), [navigate]);
  const {
    feed,
    loadStatus,
    loadErrorMessage,
    deleteStatus,
    requestDelete,
    cancelDelete,
    deleteFeed,
    retryLoad,
  } = useFeedPageModel(id, handleDeleted, t);

  let content: ReactNode = null;

  if (loadStatus === 'loading') {
    content = <p className="ui-status" aria-live="polite">{t('feedDetails.loading')}</p>;
  } else if (loadStatus === 'not-found' || loadStatus === 'error') {
    content = (
      <LoadErrorState
        message={loadStatus === 'not-found'
          ? t('feedDetails.notFound')
          : loadErrorMessage}
        canRetry={loadStatus === 'error'}
        onRetry={retryLoad}
      />
    );
  } else if (feed) {
    content = (
      <>
        <FeedCard feed={feed} asLink={false} />
        {isInboxFeed(feed) ? <InboxDetails /> : (
          <DeleteActions
            deleteStatus={deleteStatus}
            onRequestDelete={requestDelete}
            onCancelDelete={cancelDelete}
            onDelete={deleteFeed}
          />
        )}
      </>
    );
  }

  return (
    <section className="feeds-page" aria-labelledby="feed-page-title">
      <h1 id="feed-page-title" className="page-title">{t('pages.feedDetails')}</h1>
      {content}
    </section>
  );
}

function LoadErrorState({ message, canRetry, onRetry }: { message: string; canRetry: boolean; onRetry: () => void }) {
  const { t } = useTranslation();

  return (
    <>
      <p className="ui-status ui-status--error" role="alert">{message}</p>
      {canRetry ? (
        <button type="button" className="ui-button--secondary" onClick={onRetry}>{t('live.tryAgain')}</button>
      ) : null}
    </>
  );
}

function DeleteActions({
  deleteStatus,
  onRequestDelete,
  onCancelDelete,
  onDelete,
}: {
  deleteStatus: FeedDeleteStatus;
  onRequestDelete: () => void;
  onCancelDelete: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const deleteLabel = t('feedDetails.delete');
  const isConfirmingDelete = deleteStatus !== 'idle';
  const isDeleting = deleteStatus === 'deleting';

  return (
    <div className="ui-actions">
      {isConfirmingDelete ? (
        <>
          <p className="ui-status" id="delete-confirmation">{t('feedDetails.deleteQuestion')}</p>
          <div className="ui-actions__confirm" aria-describedby="delete-confirmation">
            <button type="button" className="ui-button--secondary" onClick={onCancelDelete} disabled={isDeleting} autoFocus>
              {t('auth.cancel')}
            </button>
            <button type="button" onClick={onDelete} className="ui-button--danger" disabled={isDeleting}>
              {isDeleting ? t('feedDetails.deleting') : t('feedDetails.deleteSource')}
            </button>
          </div>
        </>
      ) : (
        <button type="button" onClick={onRequestDelete} className="ui-button--danger feed-delete" disabled={isDeleting}>
          <span aria-hidden="true" className="feed-delete__size">{deleteLabel}</span>
          <span className="feed-delete__label">
            <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M6 6l12 12M6 18L18 6" />
            </svg>
            {deleteLabel}
          </span>
        </button>
      )}
      {deleteStatus === 'error' ? (
        <p className="ui-status ui-status--error" role="alert">{t('feedDetails.deleteError')}</p>
      ) : isDeleting ? (
        <p className="ui-status" aria-live="polite">{t('feedDetails.deletingSource')}</p>
      ) : null}
    </div>
  );
}
