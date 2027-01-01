import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { YoutubeTimecode } from '../../../../shared/youtubeContracts';
import { FullscreenIcon, PauseIcon, PlayIcon, VolumeIcon } from '../Icons';
import { formatVideoTime } from './formatVideoTime';
import { useAutoHideControls } from './useAutoHideControls';
import { YoutubeSeekBar } from './YoutubeSeekBar';

type YoutubePlayerControlsProps = {
  currentTime: number;
  duration: number;
  isMuted: boolean;
  isPlaying: boolean;
  onSeek: (seconds: number) => void;
  onShowNativeControls: () => void;
  onToggleMuted: () => void;
  onTogglePlayback: () => void;
  timecodes: YoutubeTimecode[];
};

export function YoutubePlayerControls({
  currentTime,
  duration,
  isMuted,
  isPlaying,
  onSeek,
  onShowNativeControls,
  onToggleMuted,
  onTogglePlayback,
  timecodes,
}: YoutubePlayerControlsProps) {
  const { t } = useTranslation();
  const rootRef = useRef<HTMLDivElement>(null);
  const playRef = useRef<HTMLButtonElement>(null);
  const shouldOnlyRevealRef = useRef(false);
  const { hide, isVisible, reveal } = useAutoHideControls(isPlaying);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const update = () => setIsFullscreen(
      document.fullscreenElement !== null
      && document.fullscreenElement === rootRef.current?.parentElement,
    );
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);

  const toggleFullscreen = () => {
    const request = isFullscreen
      ? document.exitFullscreen()
      : rootRef.current?.parentElement?.requestFullscreen();
    request?.catch(() => undefined);
  };

  return (
    <div
      ref={rootRef}
      className="youtube-controls"
      data-visible={isVisible || undefined}
      onPointerDown={(event) => {
        // A first tap has no hover to show the controls, so it must not pause the video.
        shouldOnlyRevealRef.current = event.pointerType === 'touch' && !isVisible;
      }}
      onPointerMove={(event) => {
        if (event.pointerType !== 'touch' || isVisible) reveal();
      }}
      onPointerLeave={(event) => {
        if (event.pointerType !== 'touch') hide();
      }}
      onClick={reveal}
      onFocus={reveal}
      onKeyDown={reveal}
    >
      <div
        className="youtube-controls__surface"
        onClick={() => {
          // Keep the focus in the player so its keyboard shortcuts still work.
          playRef.current?.focus({ preventScroll: true });
          if (!shouldOnlyRevealRef.current) onTogglePlayback();
        }}
      />
      <div className="youtube-controls__bar">
        <YoutubeSeekBar
          currentTime={currentTime}
          duration={duration}
          timecodes={timecodes}
          onSeek={onSeek}
          onTogglePlayback={onTogglePlayback}
        />
        <div className="youtube-controls__row">
          <ControlButton
            ref={playRef}
            label={isPlaying ? t('youtubeControls.pause') : t('youtubeControls.play')}
            onClick={onTogglePlayback}
          >
            {isPlaying ? <PauseIcon /> : <PlayIcon />}
          </ControlButton>
          <ControlButton
            label={isMuted ? t('youtubeControls.unmute') : t('youtubeControls.mute')}
            onClick={onToggleMuted}
          >
            <VolumeIcon isMuted={isMuted} />
          </ControlButton>
          <span className="youtube-controls__time">
            {formatVideoTime(currentTime)} / {formatVideoTime(duration)}
          </span>
          <ControlButton label={t('youtubeControls.showNative')} onClick={onShowNativeControls}>
            <span aria-hidden="true">YT</span>
          </ControlButton>
          {document.fullscreenEnabled ? (
            <ControlButton
              label={isFullscreen ? t('youtubeControls.exitFullscreen') : t('youtubeControls.enterFullscreen')}
              onClick={toggleFullscreen}
            >
              <FullscreenIcon isFullscreen={isFullscreen} />
            </ControlButton>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function ControlButton({ label, ...props }: React.ComponentProps<'button'> & { label: string }) {
  return <button type="button" aria-label={label} title={label} {...props} />;
}
