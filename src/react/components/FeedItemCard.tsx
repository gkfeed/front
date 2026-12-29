import { memo, useEffect, useState } from 'react';
import { readerDiagnostic } from '../services/readerDiagnostics';
import { parseLiveballMatch } from '../domain/liveballMatch';
import { isTelegramPost } from '../domain/feedItemUrls';
import { useTranslation } from 'react-i18next';
import { FeedItemCardContent } from './FeedItemCardContent';
import { useFeedItemCardModel } from './useFeedItemCardModel';
import { ArticleReaderOverlay } from './ArticleReader';
import { useArticleReader } from '../hooks/useArticleReader';
import { useTikTokCommentsPreference } from '../hooks/useTikTokCommentsPreference';
import { getFeedItemCardClassNames } from './providers/feedItemCardClassNames';

export const FeedItemCard = memo(function FeedItemCard({
  item,
  sourceTitle,
  sourceType,
  eagerPreview = false,
}: {
  eagerPreview?: boolean;
  item: Parameters<typeof useFeedItemCardModel>[0];
  sourceTitle?: string;
  sourceType?: string;
}) {
  const { t } = useTranslation();
  const model = useFeedItemCardModel(item, eagerPreview);
  const [areTikTokCommentsExpanded] = useTikTokCommentsPreference();
  const articleReader = useArticleReader(item.link);
  const { cardRef, isPreviewPending, shouldBlurNsfw, shouldHideNsfw } = model;
  const isTelegram = isTelegramPost(item.link);
  const [isScrollable, setIsScrollable] = useState(false);
  useEffect(() => {
    const card = cardRef.current;
    if (!isTelegram || shouldHideNsfw || !card || typeof ResizeObserver === 'undefined') return;

    const update = () => {
      setIsScrollable(card.scrollHeight > card.clientHeight && getComputedStyle(card).overflowY === 'auto');
    };
    const observer = new ResizeObserver(update);
    observer.observe(card);
    card.querySelectorAll(':scope > .reader-card__vk-carousel, :scope > .telegram-post').forEach((child) => {
      observer.observe(child);
    });
    return () => observer.disconnect();
  }, [cardRef, isTelegram, shouldHideNsfw, item.text]);
  useEffect(() => {
    readerDiagnostic('item-visible-status', item.id, `${model.provider}:${model.previewStatus}`);
  }, [item.id, model.provider, model.previewStatus]);
  if (shouldHideNsfw) return null;
  const isLiveballMatch = model.provider === 'liveball' && Boolean(parseLiveballMatch(item));

  return (
    <article
      ref={cardRef}
      data-reader-item-id={import.meta.env.DEV ? item.id : undefined}
      className={[
        'reader-card',
        isPreviewPending && !isLiveballMatch ? 'reader-card--preview-pending' : '',
        isLiveballMatch ? 'reader-card--liveball' : '',
        ...(isTelegram ? ['reader-card--telegram'] : getFeedItemCardClassNames(model)),
        shouldBlurNsfw ? 'reader-card--nsfw-blurred' : '',
      ].filter(Boolean).join(' ')}
      data-comments-expanded={model.provider === 'tiktok'
        ? areTikTokCommentsExpanded
        : undefined}
      tabIndex={isTelegram && isScrollable ? 0 : undefined}
      aria-label={isTelegram && isScrollable ? t('reader.telegramPost') : undefined}
      inert={shouldBlurNsfw}
      onLoadCapture={import.meta.env.DEV ? (event) => {
        if (event.target instanceof HTMLImageElement) readerDiagnostic('item-visible-image-ready', item.id, model.provider);
        else if (event.target instanceof HTMLIFrameElement) readerDiagnostic('item-visible-frame-loaded', item.id, model.provider);
      } : undefined}
      onLoadedDataCapture={import.meta.env.DEV ? (event) => {
        if (event.target instanceof HTMLVideoElement) readerDiagnostic('item-visible-video-ready', item.id, model.provider);
      } : undefined}
      onClickCapture={(event) => {
        if (!model.canReadArticle || articleReader.isOpen) return;
        const target = event.target instanceof Element ? event.target : null;
        const previewLink = target?.closest('.reader-card__preview[href]');
        if (!previewLink) return;
        event.preventDefault();
        articleReader.open();
      }}
    >
      {shouldBlurNsfw ? (
        <div className="reader-card__nsfw-shield" aria-hidden="true">
          <strong>{t('preview.adultLabel')}</strong>
          <span>{t('preview.hidden')}</span>
        </div>
      ) : null}
      <FeedItemCardContent facts={model} sourceTitle={sourceTitle} sourceType={sourceType} onOpenArticle={articleReader.open} />
      <ArticleReaderOverlay reader={articleReader} originalUrl={item.link} />
    </article>
  );
});
