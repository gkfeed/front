import { useTranslation } from 'react-i18next';
import type { SoundGestureLifecycle } from '../../hooks/useSoundGesture';
import { useTikTokPlayback } from '../../hooks/useTikTokPlayback';
import { TikTokAuthorOverlay } from './TikTokAuthorOverlay';
import { FeedItemVideoMedia } from './FeedItemVideoMedia';
import { TikTokSlideshow } from './TikTokSlideshow';

export function TikTokPreview(props: {
  href: string;
  src: string;
  title: string;
  soundGesture: SoundGestureLifecycle;
}) {
  // Remount on post changes so late requests and player state cannot affect the next post.
  return <TikTokPreviewPlayer key={props.href} {...props} />;
}

function TikTokPreviewPlayer({ href, title, soundGesture }: {
  href: string;
  src: string;
  title: string;
  soundGesture: SoundGestureLifecycle;
}) {
  const { t } = useTranslation();
  const { playback, unavailable, slow, onPlaybackError } = useTikTokPlayback(href);
  const username = getTikTokUsername(href);
  const author = playback?.author ?? (username ? { name: null, username, avatarUrl: null } : undefined);

  if (unavailable) return (
    <div className="reader-card__preview reader-card__preview--short-video reader-card__preview--tiktok">
      <div className="reader-card__media-error" role="status">
        <strong>{t('preview.tiktokUnavailable')}</strong>
        <a href={href} target="_blank" rel="noreferrer">{t('reader.openOriginal')}</a>
      </div>
      {author ? <TikTokAuthorOverlay author={author} /> : null}
    </div>
  );
  if (!playback) return (
    <div className="reader-card__preview reader-card__preview--short-video reader-card__preview--tiktok">
      <div className="reader-card__media-error" role="status">
        <strong>{t(slow ? 'preview.videoLoadingSlow' : 'preview.loadingVideo')}</strong>
        {slow ? <a href={href} target="_blank" rel="noreferrer">{t('reader.openOriginal')}</a> : null}
      </div>
      {author ? <TikTokAuthorOverlay author={author} /> : null}
    </div>
  );
  if (playback.imageUrls) return (
    <TikTokSlideshow
      imageUrls={playback.imageUrls}
      audioUrl={playback.videoUrl}
      title={title}
      soundGesture={soundGesture}
      author={author}
      onError={onPlaybackError}
    />
  );
  return (
    <FeedItemVideoMedia
      key={playback.videoUrl}
      preview={{ type: 'video', src: playback.videoUrl, alt: title }}
      overlay={author ? <TikTokAuthorOverlay author={author} /> : undefined}
      soundGesture={soundGesture}
      diagnosticId={href}
      isShortVideo
      isTikTok
      onPreviewError={onPlaybackError}
    />
  );
}

function getTikTokUsername(href: string): string | null {
  try {
    const username = new URL(href).pathname.match(/^\/@([A-Za-z0-9._-]{1,64})(?:\/|$)/)?.[1];
    return username ?? null;
  } catch {
    return null;
  }
}
