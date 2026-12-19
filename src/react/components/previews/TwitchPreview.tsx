import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { useTranslation } from 'react-i18next';

import { getTwitchThumbnailUrl, TWITCH_THUMBNAIL_REFRESH_MS } from '../../domain/twitchPreview';
import { usePageVisibility } from '../../hooks/usePageVisibility';
import { usePreviewVisibility } from '../../hooks/usePreviewVisibility';
import type { LocalizedFeedItemPreview } from '../previewLocalization';
import { TheaterPlayerShell } from './TheaterPlayerShell';
import { TwitchChat } from './TwitchChat';
import { useTheaterDialog } from './useTheaterDialog';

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
  const [isPlayerOpen, setIsPlayerOpen] = useState(false);
  const [isTheaterOpen, setIsTheaterOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const playerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setIsPlayerOpen(false);
    setIsTheaterOpen(false);
  }, [channel]);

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
        onToggleTheater={() => setIsTheaterOpen((isOpen) => !isOpen)}
      />
    );
  }

  return (
    <>
      <div className="reader-card__preview-trigger-wrap">
        <button
          type="button"
          ref={triggerRef}
          className="reader-card__preview-trigger"
          aria-label={t('preview.playTwitch', { channel })}
          onClick={() => {
            setIsPlayerOpen(true);
            setIsTheaterOpen(true);
          }}
        />
        {preview ? (
          <TwitchThumbnail key={preview.src} preview={preview} isLive={isLive} onPreviewError={onPreviewError} />
        ) : null}
      </div>
    </>
  );
}

function TwitchThumbnail({ preview, isLive, onPreviewError }: {
  preview: LocalizedFeedItemPreview;
  isLive: boolean;
  onPreviewError: () => void;
}) {
  const previewRef = useRef<HTMLDivElement>(null);
  const isInViewport = usePreviewVisibility(previewRef, '0px', 'continuous');
  const isPageVisible = usePageVisibility();
  const [version, setVersion] = useState(currentThumbnailVersion);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const thumbnailUrl = getTwitchThumbnailUrl(preview.src, version);
  const canRefresh = isLive && thumbnailUrl !== preview.src;
  const shouldRefresh = canRefresh && isInViewport && isPageVisible;
  const src = thumbnailUrl === failedSrc && loadedSrc ? loadedSrc : thumbnailUrl;

  useEffect(() => {
    if (!shouldRefresh) return;
    const refresh = () => setVersion(currentThumbnailVersion());
    refresh();
    const timer = window.setInterval(refresh, TWITCH_THUMBNAIL_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [shouldRefresh]);

  return (
    <div className="reader-card__preview" ref={previewRef}>
      <img
        src={src}
        alt={preview.alt}
        referrerPolicy="no-referrer"
        onLoad={() => { if (canRefresh) setLoadedSrc(src); }}
        onError={() => {
          if (canRefresh && loadedSrc && src !== loadedSrc) {
            setFailedSrc(src);
            return;
          }
          onPreviewError();
        }}
      />
    </div>
  );
}

function currentThumbnailVersion() {
  return Math.floor(Date.now() / TWITCH_THUMBNAIL_REFRESH_MS);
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
