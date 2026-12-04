import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { LocalizedFeedItemPreview } from '../previewLocalization';
import { PlayerPreviewButton, PlayerPreviewPoster } from './PlayerPreviewPoster';
import { TheaterPlayerShell } from './TheaterPlayerShell';
import { useHlsVideo } from './useHlsVideo';
import { useTheaterDialog } from './useTheaterDialog';
import { useTheaterPlayerState } from './useTheaterPlayerState';

const MATRESHKA_HLS_CONFIG = {
  startLevel: -1,
  capLevelToPlayerSize: true,
};

type MatreshkaPreviewProps = {
  videoId: string;
  title: string;
  videoSrc: string | null;
  preview: LocalizedFeedItemPreview | null;
  onPreviewError: () => void;
};

export function MatreshkaPreview({
  videoId,
  title,
  videoSrc,
  preview,
  onPreviewError,
}: MatreshkaPreviewProps) {
  const { t } = useTranslation();
  const { isPlayerOpen, isTheaterOpen, setIsTheaterOpen, playerRef, triggerRef, openPlayer, toggleTheater } =
    useTheaterPlayerState(videoId);

  useTheaterDialog({
    isOpen: isTheaterOpen,
    onOpenChange: setIsTheaterOpen,
    playerRef,
    triggerRef,
  });

  if (isPlayerOpen) {
    const playerTitle = t('preview.matreshkaPlayer', { title });
    return (
      <TheaterPlayerShell title={playerTitle} isTheaterOpen={isTheaterOpen} onToggleTheater={toggleTheater} shellRef={playerRef}>
        <iframe
          src={`https://matreshka.tv/embed/video/${encodeURIComponent(videoId)}`}
          title={playerTitle}
          allow="autoplay; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </TheaterPlayerShell>
    );
  }

  return (
    <div className="reader-card__preview-trigger-wrap">
      <PlayerPreviewButton ref={triggerRef} label={t('preview.playMatreshka', { title })} onClick={openPlayer} />
      <PlayerPreviewPoster preview={preview} onError={onPreviewError} className="reader-card__preview--matreshka-frame">
        {videoSrc ? <MatreshkaStreamFrame src={videoSrc} /> : null}
      </PlayerPreviewPoster>
    </div>
  );
}

function MatreshkaStreamFrame({ src }: { src: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isReady, setIsReady] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    setIsReady(false);
    setHasFailed(false);
  }, [src]);
  useHlsVideo({
    config: MATRESHKA_HLS_CONFIG,
    onFatalError: () => setHasFailed(true),
    src,
    videoRef,
  });

  if (hasFailed) return null;
  return (
    <video
      ref={videoRef}
      className={isReady ? 'reader-card__matreshka-frame--ready' : undefined}
      muted
      playsInline
      preload="auto"
      aria-hidden="true"
      tabIndex={-1}
      onLoadedMetadata={(event) => {
        const { duration } = event.currentTarget;
        event.currentTarget.currentTime = Number.isFinite(duration)
          ? Math.min(2, Math.max(0, duration - 0.1))
          : 2;
      }}
      onSeeked={() => setIsReady(true)}
      onError={() => setHasFailed(true)}
    />
  );
}
