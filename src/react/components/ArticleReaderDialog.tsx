import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { ArticlePreview } from '../../../shared/articleContracts';
import { useAsyncResource } from '../hooks/useAsyncResource';
import { useFeatureUseCases } from '../state/featureUseCasesContext';
import { getErrorStatus } from '../domain/requestError';
import { trapFocus } from '../platform/focusTrap';
import { ArticleContent } from './ArticleReaderContent';
import { BackIcon, ExternalLinkIcon } from './Icons';
import { SkeletonText } from './Skeleton';
import { StateMessage } from './StateMessage';

export function ArticleReaderDialog({
  article,
  status,
  originalUrl,
  onClose,
  onRetry,
}: {
  article: ArticlePreview | undefined;
  status: 'idle' | 'loading' | 'success' | 'error';
  originalUrl: string;
  onClose: () => void;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const { preview } = useFeatureUseCases();
  const [summaryUrl, setSummaryUrl] = useState<string | null>(null);
  const loadSummary = useCallback((signal: AbortSignal) => (
    preview.loadArticleSummary(originalUrl, signal)
  ), [preview, originalUrl]);
  const summary = useAsyncResource(loadSummary, {
    enabled: Boolean(article) && summaryUrl === originalUrl,
    key: originalUrl,
    timeoutMs: 35_000,
  });
  const summaryUnavailable = getErrorStatus(summary.error) === 503;
  const isLoading = status === 'loading' || status === 'idle';
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const returnFocus = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      if (returnFocus?.isConnected) returnFocus.focus();
    };
  }, []);

  return (
    <div
      ref={dialogRef}
      className="article-reader"
      role="dialog"
      aria-modal="true"
      aria-label={t('article.title')}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
          return;
        }
        trapFocus(event, dialogRef.current, { fallback: null });
      }}
    >
      <button
        className="article-reader__backdrop"
        type="button"
        tabIndex={-1}
        aria-label={t('article.close')}
        onClick={onClose}
      />
      <section className="article-reader__sheet">
        <header className="article-reader__toolbar">
          <button ref={closeRef} className="article-reader__close" type="button" onClick={onClose}>
            <BackIcon />
            {t('article.close')}
          </button>
          <button
            className="article-reader__summary-button ui-button--secondary"
            type="button"
            disabled={!article || status !== 'success' || summary.isLoading || summary.status === 'success'}
            onClick={() => {
              if (summary.status === 'error') summary.retry();
              else setSummaryUrl(originalUrl);
            }}
          >
            {t(summary.isLoading ? 'article.summarizingButton' : 'article.summarize')}
          </button>
          <a href={article?.url ?? originalUrl} target="_blank" rel="noreferrer">
            {t('article.original')}
            <ExternalLinkIcon />
          </a>
        </header>
        <div className={`article-reader__content${isLoading ? ' article-reader__content--loading' : ''}`} tabIndex={-1}>
          {isLoading ? (
            <>
              <p className="sr-only" role="status">{t('article.loading')}</p>
              <ArticleSkeleton />
            </>
          ) : null}
          {status === 'error' ? (
            <div className="article-reader__status">
              <StateMessage kind="error" compact title={t('article.error')} message={t('article.errorHint')}>
                <button type="button" className="ui-button--secondary" onClick={onRetry}>{t('live.tryAgain')}</button>
              </StateMessage>
            </div>
          ) : null}
          {summary.status !== 'idle' ? (
            <section className="article-reader__summary" aria-label={t('article.summaryTitle')} aria-busy={summary.isLoading}>
              <h2>{t('article.summaryTitle')}</h2>
              {summary.isLoading ? <p role="status">{t('article.summarizing')}</p> : null}
              {summary.result ? <p lang="ru" role="status">{summary.result.summary}</p> : null}
              {summary.status === 'error' ? <StateMessage
                kind="error"
                compact
                headingLevel={3}
                title={t(summaryUnavailable ? 'article.summaryUnavailable' : 'article.summaryError')}
                message={t(summaryUnavailable ? 'article.summaryUnavailableHint' : 'app.loadErrorHint')}
              >
                <button type="button" className="ui-button--secondary" onClick={summary.retry}>{t('live.tryAgain')}</button>
              </StateMessage> : null}
            </section>
          ) : null}
          {article ? <ArticleContent article={article} /> : null}
        </div>
      </section>
    </div>
  );
}

/** Uses the markup of ArticleContent so that the loaded title takes the same place. */
function ArticleSkeleton() {
  return (
    <div className="article-reader__article" aria-hidden="true">
      <h1><SkeletonText width="78%" /></h1>
      <p className="article-reader__byline"><SkeletonText width="30%" /></p>
      {Array.from({ length: 3 }, (_, index) => (
        <p key={index}>
          {['100%', '96%', '99%', '62%'].map(width => <SkeletonText key={width} width={width} />)}
        </p>
      ))}
    </div>
  );
}
