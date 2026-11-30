import { useEffect, useLayoutEffect, type RefObject } from 'react';
import { readerDiagnostic } from '../services/readerDiagnostics';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import type { FeedRecommendationScore } from '../../../shared/recommendationScoring';
import { FeedScoreBar } from './FeedScoreBar';

import { isShortVideoFeedItem, isTikTokFeedItem } from '../domain/feedItemProviderPresentation';
import { useAutomaticReaderFullscreen } from '../hooks/useAutomaticReaderFullscreen';
import type { FeedItem } from '../types';
import { FeedItemCard } from './FeedItemCard';
import { ReaderReviewActions } from './ReaderReviewActions';
import { ReaderMobileRail } from './ReaderMobileRail';
import { FeedPriorityControls } from './FeedPriorityControls';
import { usePluginPreferences } from '../state/usePluginPreferences';

export function ReaderReview({
  item,
  sourceTitle,
  feedScore,
  remainingCount,
  hasKeptItems,
  isDeleting,
  reviewPanelRef,
  onKeep,
  onDelete,
  onReset,
}: {
  item: FeedItem;
  sourceTitle?: string;
  feedScore?: FeedRecommendationScore;
  remainingCount: number;
  hasKeptItems: boolean;
  isDeleting: boolean;
  reviewPanelRef: RefObject<HTMLDivElement | null>;
  onKeep: () => void;
  onDelete: () => void;
  onReset: () => void;
}) {
  const { t } = useTranslation();
  const { disabledPlugins } = usePluginPreferences();
  const isShortVideo = isShortVideoFeedItem(item, disabledPlugins);
  const isTikTok = isTikTokFeedItem(item, disabledPlugins);
  const isFullscreen = useAutomaticReaderFullscreen({
    itemId: item.id,
    shouldEnterAutomatically: isShortVideo,
  });
  const feedTitle = sourceTitle || t('feedScores.unknownFeed', { id: item.feedId });
  const reviewActions = { isDeleting, onKeep, onDelete };
  useLayoutEffect(() => {
    const scrollport = reviewPanelRef.current?.closest<HTMLElement>('.reader');
    if (isFullscreen && scrollport) scrollport.scrollTop = 0;
  }, [isFullscreen, item.id, reviewPanelRef]);
  useEffect(() => {
    const postId = isTikTok ? item.link.match(/\/(?:video|v)\/(\d+)/)?.[1] : undefined;
    readerDiagnostic('item-current', item.id, postId ? `tiktok:${postId}` : undefined);
  }, [item.id, item.link, isTikTok]);
  useLayoutEffect(() => {
    if (!import.meta.env.DEV || typeof requestAnimationFrame === 'undefined') return undefined;
    readerDiagnostic('item-layout-commit', item.id, `visibility=${document.visibilityState}:focus=${document.hasFocus()}`);
    const timer = window.setTimeout(() => readerDiagnostic('item-after-commit-timer', item.id), 0);
    const frame = requestAnimationFrame(() => readerDiagnostic('item-first-frame', item.id));
    return () => {
      readerDiagnostic('item-layout-cleanup', item.id);
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [item.id]);

  return (
    <div
      ref={reviewPanelRef}
      id="reader-review-panel"
      className={[
        'reader__item',
        !isShortVideo ? 'reader__item--card-flow' : '',
        isFullscreen ? 'reader__item--fullscreen' : '',
        isShortVideo ? 'reader__item--short-video' : '',
        isTikTok ? 'reader__item--tiktok' : '',
      ].filter(Boolean).join(' ')}
      role="region"
      aria-label={t('reader.reviewView')}
      onPointerDownCapture={import.meta.env.DEV ? (event) => {
        const target = event.target instanceof Element ? event.target.closest('button') : null;
        if (!target?.matches('.reader__keep, .ui-button--danger, .reader__mobile-keep, .reader__mobile-delete')) return;
        readerDiagnostic('decision-pointer', item.id, `dispatch-delay-ms=${Math.max(0, Math.round(performance.now() - event.timeStamp))}`);
      } : undefined}
      onClickCapture={import.meta.env.DEV ? (event) => {
        const target = event.target instanceof Element ? event.target.closest('button') : null;
        if (!target?.matches('.reader__keep, .ui-button--danger, .reader__mobile-keep, .reader__mobile-delete')) return;
        readerDiagnostic('decision-click', item.id, `dispatch-delay-ms=${Math.max(0, Math.round(performance.now() - event.timeStamp))}`);
      } : undefined}
    >
      <FeedItemCard key={item.id} item={item} sourceTitle={sourceTitle} />
      {isShortVideo ? (
        <ReaderMobileRail
          {...reviewActions}
          copyLink={isTikTok ? item.link : undefined}
        />
      ) : null}
      <div className="reader__footer">
        <ReaderReviewActions compact={isFullscreen} {...reviewActions} />
        <div className="reader__count-row">
          <Link className="reader__feed-score" to="/scores" aria-label={t('feedScores.openScore', { title: feedTitle })}>
            <FeedScoreBar score={feedScore} title={feedTitle} />
          </Link>
          <FeedPriorityControls feedId={item.feedId} />
          <div className="reader__remaining">
            {hasKeptItems ? (
              <button type="button" className="reader__reset" aria-label={t('reader.resetKeptItems')} onClick={onReset}>
                {t('reader.reset')}
              </button>
            ) : null}
            <span className="reader__count">{t('reader.remaining', { count: remainingCount })}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
