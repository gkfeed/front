import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import type { LocalizedFeedItemPreview } from '../previewLocalization';
import { PlayerPreviewButton } from './PlayerPreviewPoster';
import { TheaterPlayerShell } from './TheaterPlayerShell';
import { useTheaterDialog } from './useTheaterDialog';
import { useTheaterPlayerState } from './useTheaterPlayerState';

type KickPreviewProps = {
  channel: string;
  onPreviewError: () => void;
  preview: LocalizedFeedItemPreview | null;
  isLive?: boolean;
  onPlayerOpenChange?: (isOpen: boolean) => void;
};

export function KickPreview({
  channel,
  onPreviewError,
  preview,
  isLive = true,
  onPlayerOpenChange,
}: KickPreviewProps) {
  const { t } = useTranslation();
  const { isPlayerOpen, isTheaterOpen, setIsTheaterOpen, playerRef, triggerRef, openPlayer, toggleTheater } =
    useTheaterPlayerState(channel);

  useEffect(() => {
    onPlayerOpenChange?.(isPlayerOpen && isTheaterOpen);
  }, [isPlayerOpen, isTheaterOpen, onPlayerOpenChange]);

  useTheaterDialog({
    initialFocusSelector: 'button, iframe',
    isOpen: isTheaterOpen,
    onOpenChange: setIsTheaterOpen,
    playerRef,
    triggerRef,
  });

  if (!isPlayerOpen) {
    return (
      <div className="reader-card__preview-trigger-wrap">
        <PlayerPreviewButton ref={triggerRef} label={t('preview.playKick', { channel })} onClick={openPlayer} />
        {preview ? (
          <div className="reader-card__preview">
            <img src={preview.src} alt={preview.alt} referrerPolicy="no-referrer" onError={onPreviewError} />
          </div>
        ) : null}
      </div>
    );
  }

  const playerTitle = t('preview.kickPlayer', { channel });
  return (
    <TheaterPlayerShell
      title={playerTitle}
      isTheaterOpen={isTheaterOpen}
      onToggleTheater={toggleTheater}
      shellRef={playerRef}
    >
      {isLive ? (
        <iframe
          src={`https://player.kick.com/${encodeURIComponent(channel)}?autoplay=true`}
          title={playerTitle}
          allow="autoplay; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      ) : (
        <div className="reader-card__player-ended" role="status">{t('live.streamEnded')}</div>
      )}
    </TheaterPlayerShell>
  );
}
