import { useCallback, useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';

import '../../styles/feeds.css';
import '../../styles/feed-details.css';
import { FeedDetails } from '../components/FeedDetails';
import { FeedDetailsSkeleton } from '../components/FeedDetailsSkeleton';
import { StateMessage } from '../components/StateMessage';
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

  if (loadStatus === 'not-found') {
    return (
      <section className="feeds-page" aria-label={t('pages.feedDetails')}>
        <StateMessage kind="missing" title={t('feedDetails.notFound')} message={t('feedDetails.notFoundHint')}>
          <Link className="ui-button--secondary" to="/">{t('feedDetails.back')}</Link>
        </StateMessage>
      </section>
    );
  }

  let content: ReactNode = null;

  if (loadStatus === 'loading') {
    content = (
      <>
        <p className="sr-only" role="status">{t('feedDetails.loading')}</p>
        <FeedDetailsSkeleton />
      </>
    );
  } else if (loadStatus === 'error') {
    content = (
      <StateMessage kind="error" title={t('feedDetails.loadError')} message={loadErrorMessage}>
        <button type="button" className="ui-button--secondary" onClick={retryLoad}>{t('live.tryAgain')}</button>
      </StateMessage>
    );
  } else if (feed) {
    content = (
      <>
        <FeedDetails feed={feed} />
        {!isInboxFeed(feed) && (
          <DeleteActions
            title={feed.title}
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
    <section className="feeds-page feed-details" aria-label={t('pages.feedDetails')}>
      <Link to="/" className="feed-details__back">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7" /></svg>
        {t('feedDetails.back')}
      </Link>
      {content}
    </section>
  );
}

function DeleteActions({
  title,
  deleteStatus,
  onRequestDelete,
  onCancelDelete,
  onDelete,
}: {
  title: string;
  deleteStatus: FeedDeleteStatus;
  onRequestDelete: () => void;
  onCancelDelete: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const trigger = useRef<HTMLButtonElement>(null);
  const confirm = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const isDeleting = deleteStatus === 'deleting';

  useEffect(() => {
    if (deleteStatus === 'idle' && restoreFocus.current) trigger.current?.focus();
    if (deleteStatus === 'error') confirm.current?.focus();
  }, [deleteStatus]);

  if (deleteStatus === 'idle') {
    return (
      <button
        ref={trigger}
        type="button"
        className="ui-button--danger"
        onClick={() => {
          restoreFocus.current = true;
          onRequestDelete();
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7" />
        </svg>
        {t('feedDetails.deleteSource')}
      </button>
    );
  }

  return (
    <div
      className="feed-details__confirm"
      role="group"
      aria-labelledby="delete-confirmation"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onCancelDelete();
      }}
    >
      <p id="delete-confirmation">{t('feedDetails.deleteQuestion', { title })}</p>
      <div className="feed-details__actions">
        <button type="button" className="ui-button--secondary" onClick={onCancelDelete} disabled={isDeleting} autoFocus>
          {t('auth.cancel')}
        </button>
        <button ref={confirm} type="button" onClick={onDelete} className="ui-button--danger" disabled={isDeleting}>
          {isDeleting ? t('feedDetails.deleting') : t('feedDetails.delete')}
        </button>
      </div>
      {deleteStatus === 'error' ? (
        <p className="field__error" role="alert">{t('feedDetails.deleteError')}</p>
      ) : isDeleting ? (
        <p className="sr-only" aria-live="polite">{t('feedDetails.deletingSource')}</p>
      ) : null}
    </div>
  );
}
