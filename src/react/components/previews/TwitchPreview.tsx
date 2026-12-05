import { useEffect, useState } from 'react';
import type { RefObject } from 'react';
import { useTranslation } from 'react-i18next';

import type { LocalizedFeedItemPreview } from '../previewLocalization';
import { PlayerPreviewButton, PlayerPreviewPoster } from './PlayerPreviewPoster';
import { TheaterPlayerShell } from './TheaterPlayerShell';
import { TwitchChat } from './TwitchChat';
import { useTheaterDialog } from './useTheaterDialog';
import { useTheaterPlayerState } from './useTheaterPlayerState';

type TwitchPreviewProps = {
  channel: string;
  onPreviewError: () => void;
  preview: LocalizedFeedItemPreview | null;
  isLive?: boolean;
  onPlayerOpenChange?: (isOpen: boolean) => void;
};

export function TwitchPreview({
  channel,
  onPreviewError,
  preview,
  isLive = true,
  onPlayerOpenChange,
}: TwitchPreviewProps) {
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

  if (isPlayerOpen) {
    return (
      <TwitchPlayer
        channel={channel}
        isLive={isLive}
        isTheaterOpen={isTheaterOpen}
        shellRef={playerRef}
        onToggleTheater={toggleTheater}
      />
    );
  }

  return (
    <div className="reader-card__preview-trigger-wrap">
      <PlayerPreviewButton ref={triggerRef} label={t('preview.playTwitch', { channel })} onClick={openPlayer} />
      <PlayerPreviewPoster preview={preview} onError={onPreviewError} />
    </div>
  );
}

type TwitchPlayerProps = {
  channel: string;
  isLive: boolean;
  isTheaterOpen: boolean;
  onToggleTheater: () => void;
  shellRef: RefObject<HTMLDivElement | null>;
};

function TwitchPlayer({ channel, isLive, isTheaterOpen, onToggleTheater, shellRef }: TwitchPlayerProps) {
  const { t } = useTranslation();
  const [isChatOpen, setIsChatOpen] = useState(false);
  const parameters = new URLSearchParams({
    channel,
    parent: window.location.hostname || 'localhost',
    autoplay: 'true',
  });
  const playerTitle = t('preview.twitchPlayer', { channel });

  return (
    <TheaterPlayerShell
      title={playerTitle}
      isTheaterOpen={isTheaterOpen}
      onToggleTheater={onToggleTheater}
      shellRef={shellRef}
      aside={isChatOpen && isLive ? <TwitchChat channel={channel} /> : undefined}
      toolbar={isLive ? (
        <button
          type="button"
          className="reader-card__comments-toggle"
          aria-label={isChatOpen ? t('twitchChat.hide') : t('twitchChat.show')}
          aria-pressed={isChatOpen}
          aria-controls={`twitch-chat-${channel}`}
          onClick={() => setIsChatOpen((value) => !value)}
        >
          <span aria-hidden="true">☰</span>
          {t('twitchChat.chat')}
        </button>
      ) : undefined}
    >
      {isLive ? (
        <iframe
          src={`https://player.twitch.tv/?${parameters}`}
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
