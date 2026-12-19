import { useTikTokPreferences } from '../../state/useTikTokPreferences';
import { TikTokPreview } from './TikTokPreview';
import type { ReactNode } from 'react';

import type { LocalizedFeedItemPreview } from '../previewLocalization';
import { isAppleMobileDevice } from '../../domain/device';
import { useSoundGesture } from '../../hooks/useSoundGesture';
import { TikTokEmbed } from './TikTokEmbed';

type EmbedPreview = LocalizedFeedItemPreview & { type: 'embed' };

export function FeedItemEmbedMedia({
  href,
  preview,
  isShortVideo,
  isTikTok,
  overlay,
}: {
  href: string;
  preview: EmbedPreview;
  isShortVideo: boolean;
  isTikTok: boolean;
  overlay?: ReactNode;
}) {
  const { playbackMode } = useTikTokPreferences();
  const soundGesture = useSoundGesture(isAppleMobileDevice(), preview.src);
  const embed = isTikTok ? (
    playbackMode === 'preview'
      ? <TikTokPreview href={href} src={preview.src} title={preview.alt} soundGesture={soundGesture} />
      : <TikTokEmbed src={preview.src} title={preview.alt} soundGesture={soundGesture} />
  ) : (
    <div className={`reader-card__preview ${isShortVideo
      ? 'reader-card__preview--short-video reader-card__preview--instagram'
      : 'reader-card__preview--video reader-card__preview--embed'}`}>
      <iframe
        src={preview.src}
        title={preview.alt}
        allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </div>
  );

  return overlay ? (
    <div className="reader-card__media-stack">
      {embed}
      {overlay}
    </div>
  ) : embed;
}
