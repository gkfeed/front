import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SoundGestureLifecycle } from '../../hooks/useSoundGesture';
import { useTikTokPlayback } from '../../hooks/useTikTokPlayback';
import { TikTokAuthorOverlay } from './TikTokAuthorOverlay';
import { FeedItemVideoMedia } from './FeedItemVideoMedia';
import { MediaError } from './MediaError';
import { TikTokEmbed } from './TikTokEmbed';
import { TikTokSlideshow } from './TikTokSlideshow';

type TikTokPreviewProps = { href: string; src: string; title: string; soundGesture: SoundGestureLifecycle };

export function TikTokPreview(props: TikTokPreviewProps) {
  // Remount on post changes so late requests and player state cannot affect the next post.
  return <TikTokPreviewPlayer key={props.href} {...props} />;
}

function TikTokPreviewPlayer({ href, src, title, soundGesture }: TikTokPreviewProps) {
  const { t } = useTranslation();
  const { playback, unavailable, regionRestricted, slow, onPlaybackError } = useTikTokPlayback(href);
  const [showEmbed, setShowEmbed] = useState(false);
  const username = getTikTokUsername(href);
  const author = playback?.author ?? (username ? { name: null, username, avatarUrl: null } : undefined);

  // The server cannot load posts hidden from its region, but TikTok's own player
  // loads in the viewer's browser, which may be elsewhere.
  if (regionRestricted && showEmbed) return <TikTokEmbed src={src} title={title} soundGesture={soundGesture} />;
  if (regionRestricted) return (
    <div className="reader-card__preview reader-card__preview--short-video reader-card__preview--tiktok">
      <MediaError title={t('preview.tiktokRegionBlocked')} role="status">
        <button type="button" className="ui-button--secondary" onClick={() => setShowEmbed(true)}>
          {t('preview.watchInTikTokPlayer')}
        </button>
        <a href={href} target="_blank" rel="noreferrer">{t('reader.openOriginal')}</a>
      </MediaError>
      {author ? <TikTokAuthorOverlay author={author} /> : null}
    </div>
  );
  if (unavailable || !playback) {
    const message = unavailable ? 'preview.tiktokUnavailable'
      : slow ? 'preview.videoLoadingSlow' : 'preview.loadingVideo';
    return (
      <div className="reader-card__preview reader-card__preview--short-video reader-card__preview--tiktok">
        <MediaError title={t(message)} role="status">
          {unavailable || slow ? <a href={href} target="_blank" rel="noreferrer">{t('reader.openOriginal')}</a> : null}
        </MediaError>
        {author ? <TikTokAuthorOverlay author={author} /> : null}
      </div>
    );
  }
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
