import { useEffect, useLayoutEffect, useRef } from 'react';
import { readerDiagnostic } from '../services/readerDiagnostics';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import type { FeedRecommendationScore } from '../../../shared/recommendationScoring';
import { FeedScoreBar } from './FeedScoreBar';

import { isShortVideoFeedItem, isTikTokFeedItem } from '../domain/feedItemProviderPresentation';
import { useAutomaticReaderFullscreen } from '../hooks/useAutomaticReaderFullscreen';
import type { FeedItem } from '../types';
import { FeedItemCard } from './FeedItemCard';
import { ItemDelivery } from './ItemDelivery';
import { ShareItemButton } from './ShareItemButton';
import { ReaderReviewActions } from './ReaderReviewActions';
import { ReaderMobileRail } from './ReaderMobileRail';
import { FeedPriorityControls } from './FeedPriorityControls';
import { usePluginPreferences } from '../state/pluginPreferencesContext';

export function ReaderReview({
  item,
  sourceTitle,
  sourceType,
  feedScore,
  remainingCount,
  hasKeptItems,
  isDeleting,
  onKeep,
  onDelete,
  onReset,
}: {
  item: FeedItem;
  sourceTitle?: string;
  sourceType?: string;
  feedScore?: FeedRecommendationScore;
  remainingCount: number;
  hasKeptItems: boolean;
  isDeleting: boolean;
  onKeep: () => void;
  onDelete: () => void;
  onReset: () => void;
}) {
  const { t } = useTranslation();
  const reviewPanelRef = useRef<HTMLDivElement>(null);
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
  }, [isFullscreen, item.id]);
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
        item.delivery ? 'reader__item--delivered' : '',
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
      {item.delivery ? <ItemDelivery delivery={item.delivery} /> : null}
      <FeedItemCard eagerPreview key={item.id} item={item} sourceTitle={sourceTitle} sourceType={sourceType} />
      {isShortVideo ? (
        <ReaderMobileRail
          {...reviewActions}
          item={item}
          copyLink={isTikTok ? item.link : undefined}
        />
      ) : null}
      <div className="reader__footer">
        <div className="reader__count-row">
          <div className="reader__remaining">
            <span className="reader__count">{t('reader.remaining', { count: remainingCount })}</span>
            <Link className="reader__feed-score" to="/scores" aria-label={t('feedScores.openScore', { title: feedTitle })}>
              <FeedScoreBar score={feedScore} title={feedTitle} />
            </Link>
            {hasKeptItems ? (
              <button type="button" className="reader__reset" aria-label={t('reader.resetKeptItems')} onClick={onReset}>
                <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 11a9 9 0 1 1 2 7M3 4v7h7" />
                </svg>
                {t('reader.reset')}
              </button>
            ) : null}
          </div>
          <ShareItemButton item={item} />
          <FeedPriorityControls feedId={item.feedId} />
        </div>
        <ReaderReviewActions {...reviewActions} />
      </div>
    </div>
  );
}
