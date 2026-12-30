import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { feedDisplayTitle } from '../presentation/feedLabels';

import '../../styles/reader.css';
import { ReaderReview } from '../components/ReaderReview';
import { ReaderProviderPreloader } from '../components/ReaderProviderPreloader';
import { ReaderScroll } from '../components/ReaderScroll';
import { ReaderFullscreenButton } from '../components/ReaderFullscreenButton';
import { FeedRenameContext } from '../components/feedRenameContext';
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
    renameFeed,
    recoverDeletion,
    resetReview,
    retryLoad,
    mode,
    itemOrder,
    hasLoadedContent,
    loadErrorMessage,
  } = useReaderPageModel(t);

  const currentSource = sources.find((source) => source.id === currentItem?.feedId);

  // React development performance tracks serialize changed props. Never pass
  // the full feed (including base64 bodies) across this preloading boundary.
  const upcomingProviders = useMemo(
    () => nextItems.slice(0, 3).map(({ id, link, title }) => ({ id, link, title })),
    [nextItems],
  );

  return (
    <FeedRenameContext value={renameFeed}>
      <ReaderProviderPreloader enabled={mode === 'review'} upcoming={upcomingProviders} />
      <div className="reader__fullscreen-toolbar">
        <ReaderFullscreenButton enableKeyboardShortcut />
      </div>
      <section className="reader" aria-labelledby="reader-page-title">
        <h1 id="reader-page-title" className="sr-only">{t('pages.reader')}</h1>
        <ReaderDeletionErrors deletions={failedDeletions} onRecover={recoverDeletion} />
        <p className="sr-only" aria-live="polite" aria-atomic="true">
          {mode === 'review' && currentItem
            ? t('reader.currentItemAnnouncement', {
              title: currentItem.title || currentItem.text,
              count: remainingCount,
            })
            : ''}
        </p>
        {isLoading ? <ReaderLoading /> : null}
        {loadFailed ? (
          <div className="reader__state" role="alert">
            <svg aria-hidden="true" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7.5v5.5M12 16.5v.01" />
            </svg>
            <p>{loadErrorMessage}</p>
            <button type="button" className="ui-button--accent" onClick={retryLoad}>{t('live.tryAgain')}</button>
          </div>
        ) : null}
        {hasLoadedContent && items.length === 0 && !(mode === 'review' && currentItem) ? (
          <div className="reader__state reader__state--done">
            <svg aria-hidden="true" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="9" />
              <path d="m8 12.5 2.75 2.75L16 9.5" />
            </svg>
            <h2>{t('reader.caughtUp')}</h2>
            <p>{t('reader.noMore')}</p>
            <button type="button" className="ui-button--accent" onClick={retryLoad}>{t('reader.checkAgain')}</button>
          </div>
        ) : null}
        {mode === 'review' && currentItem ? (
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
        {mode === 'review' && hasLoadedContent && items.length > 0 && !currentItem ? (
          <div id="reader-review-panel" className="reader__state" role="region" aria-label={t('reader.reviewView')}>
            <svg aria-hidden="true" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="9" />
              <path d="m8 12.5 2.75 2.75L16 9.5" />
            </svg>
            <h2>{t('reader.reviewedEverything')}</h2>
            <p>{hasKeptItems ? t('reader.reviewKeptItems') : t('reader.switchToScroll')}</p>
            <div className="reader__state-actions">
              {hasKeptItems ? (
                <button type="button" className="reader__reset" onClick={resetReview}>
                  {t('reader.readAgain')}
                </button>
              ) : null}
              <button type="button" className="ui-button--accent" onClick={retryLoad}>
                {t('reader.checkAgain')}
              </button>
            </div>
          </div>
        ) : null}
        {mode === 'scroll' && hasLoadedContent && items.length > 0 ? (
          <ReaderScroll key={itemOrder} items={items} sources={sources} />
        ) : null}
      </section>
    </FeedRenameContext>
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
