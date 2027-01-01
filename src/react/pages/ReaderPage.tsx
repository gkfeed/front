import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { feedDisplayTitle } from '../presentation/feedLabels';

import '../../styles/reader.css';
import { ReaderReview } from '../components/ReaderReview';
import { ReaderProviderPreloader } from '../components/ReaderProviderPreloader';
import { ReaderFullscreenButton } from '../components/ReaderFullscreenButton';
import { StateMessage } from '../components/StateMessage';
import { StoryVideoContext } from '../components/previews/storyVideoContext';
import {
  useReaderPageModel,
  type FeedItemDeletion,
} from '../adapters/reader/useReaderPageModel';

export function ReaderPage() {
  const { t } = useTranslation();
  const {
    items,
    sources,
    currentItem,
    currentFeedScore,
    isLoading,
    isDeleting,
    loadFailed,
    failedDeletions,
    remainingCount,
    nextItems,
    takeStoryVideo,
    hasKeptItems,
    keepItem,
    deleteItem,
    recoverDeletion,
    resetReview,
    retryLoad,
    hasLoadedContent,
    loadErrorMessage,
  } = useReaderPageModel(t);

  const hasReviewedItems = items.length > 0;
  const canReadAgain = hasReviewedItems && hasKeptItems;
  const currentSource = sources.find((source) => source.id === currentItem?.feedId);

  // React development performance tracks serialize changed props. Never pass
  // the full feed (including base64 bodies) across this preloading boundary.
  const upcomingProviders = useMemo(
    () => nextItems.slice(0, 3).map(({ id, link, title }) => ({ id, link, title })),
    [nextItems],
  );

  return (
    <>
      <ReaderProviderPreloader upcoming={upcomingProviders} />
      <div className="reader__fullscreen-toolbar">
        <ReaderFullscreenButton enableKeyboardShortcut />
      </div>
      <section className="reader" aria-labelledby="reader-page-title">
        <h1 id="reader-page-title" className="sr-only">{t('pages.reader')}</h1>
        <ReaderDeletionErrors deletions={failedDeletions} onRecover={recoverDeletion} />
        <p className="sr-only" aria-live="polite" aria-atomic="true">
          {currentItem
            ? t('reader.currentItemAnnouncement', {
              title: currentItem.title || currentItem.text,
              count: remainingCount,
            })
            : ''}
        </p>
        {isLoading ? <ReaderLoading /> : null}
        {loadFailed ? (
          <div className="reader__state">
            <StateMessage kind="error" compact={Boolean(currentItem)} title={t('reader.loadError')} message={loadErrorMessage}>
              <button type="button" className="ui-button--secondary" onClick={retryLoad}>{t('live.tryAgain')}</button>
            </StateMessage>
          </div>
        ) : null}
        {currentItem ? (
          <StoryVideoContext value={takeStoryVideo}>
            <ReaderReview
              key={currentItem.id}
              item={currentItem}
              feedScore={currentFeedScore}
              sourceTitle={currentSource && feedDisplayTitle(currentSource, t)}
              sourceType={currentSource?.type}
              remainingCount={remainingCount}
              hasKeptItems={hasKeptItems}
              isDeleting={isDeleting}
              onKeep={keepItem}
              onDelete={deleteItem}
              onReset={resetReview}
            />
          </StoryVideoContext>
        ) : null}
        {hasLoadedContent && !currentItem ? (
          <div
            className="reader__state"
            {...(hasReviewedItems ? { id: 'reader-review-panel', role: 'region', 'aria-label': t('reader.reviewView') } : {})}
          >
            <StateMessage
              kind="done"
              title={t(hasReviewedItems ? 'reader.reviewedEverything' : 'reader.caughtUp')}
              message={t(canReadAgain ? 'reader.reviewKeptItems' : 'reader.noMore')}
            >
              <div className="reader__state-actions">
                {canReadAgain ? (
                  <button type="button" className="ui-button--secondary" onClick={resetReview}>
                    {t('reader.readAgain')}
                  </button>
                ) : null}
                <button type="button" className="ui-primary-button" onClick={retryLoad}>
                  {t('reader.checkAgain')}
                </button>
              </div>
            </StateMessage>
          </div>
        ) : null}
      </section>
    </>
  );
}

function ReaderDeletionErrors({
  deletions,
  onRecover,
}: {
  deletions: FeedItemDeletion[];
  onRecover: (itemId: number) => void;
}) {
  const { t } = useTranslation();
  if (deletions.length === 0) return null;

  return (
    <div className="reader__deletion-errors" aria-label={t('reader.deletionErrors')}>
      {deletions.map((deletion) => (
        <div role="alert" key={deletion.itemId}>
          <button
            type="button"
            className="reader__deletion-error"
            onClick={() => onRecover(deletion.itemId)}
          >
            <span>{t('reader.deleteError', { title: deletion.title || t('feed.item') })}</span>
            <span className="ui-button--secondary">{t('reader.recoverDeletedItem')}</span>
          </button>
        </div>
      ))}
    </div>
  );
}

function ReaderLoading() {
  const { t } = useTranslation();

  return (
    <div className="reader__loading" role="status" aria-label={t('reader.loading')}>
      <div className="reader__loading-line reader__loading-line--short" />
      <div className="reader__loading-line reader__loading-line--title" />
      <div className="reader__loading-line" />
      <div className="reader__loading-line" />
    </div>
  );
}
