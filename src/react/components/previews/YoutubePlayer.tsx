import { useCallback, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';

import { useYoutubeResource } from '../../hooks/useYoutubeResource';
import { ClockIcon, CommentsIcon, ExternalLinkMark } from '../Icons';
import { MediaError } from './MediaError';
import { useFeatureUseCases } from '../../state/featureUseCasesContext';

import { PlayerSpeedToggle, PlayerToggle, TheaterPlayerShell } from './TheaterPlayerShell';
import { YoutubeComments } from './YoutubeComments';
import { YoutubePlayerControls } from './YoutubePlayerControls';
import { YoutubeTimecodes } from './YoutubeTimecodes';
import { useYoutubePlayerController } from './useYoutubePlayerController';
import { sendPlaybackRate, sendPlayerCommand } from './youtubePlayerProtocol';

type YoutubePlayerProps = {
  videoId: string;
  title: string;
  isTheaterOpen: boolean;
  isDoubleSpeed: boolean;
  isPlaying: boolean;
  resumePosition: number | null;
  onPlaybackStateChange: (isPlaying: boolean) => void;
  onToggleTheater: () => void;
  onTogglePlaybackSpeed: () => void;
  shellRef: RefObject<HTMLDivElement | null>;
};

export function YoutubePlayer({
  videoId,
  title,
  isTheaterOpen,
  isDoubleSpeed,
  isPlaying,
  resumePosition,
  onPlaybackStateChange,
  onToggleTheater,
  onTogglePlaybackSpeed,
  shellRef,
}: YoutubePlayerProps) {
  const [isPlayerUnavailable, setIsPlayerUnavailable] = useState(false);
  const markPlayerUnavailable = useCallback(() => setIsPlayerUnavailable(true), []);
  const [isApiUnavailable, setIsApiUnavailable] = useState(false);
  // YouTube reads these only while the iframe loads, so they change together with its key.
  const [embed, setEmbed] = useState({
    hasNativeControls: false,
    isMuted: false,
    startPosition: resumePosition,
  });
  const { hasNativeControls } = embed;
  // Until playback starts, clicks must reach YouTube's own play button.
  const [hasStarted, setHasStarted] = useState(false);
  const handlePlaybackStateChange = (nextIsPlaying: boolean) => {
    if (nextIsPlaying) setHasStarted(true);
    onPlaybackStateChange(nextIsPlaying);
  };
  const handleApiUnavailable = useCallback(() => {
    setIsApiUnavailable(true);
    setEmbed((current) => ({ ...current, hasNativeControls: true }));
  }, []);
  const { currentTime, duration, iframeRef, isMuted, seekTo, toggleMuted } = useYoutubePlayerController({
    hasNativeControls,
    isDoubleSpeed,
    onApiUnavailable: handleApiUnavailable,
    onPlaybackStateChange: handlePlaybackStateChange,
    onPlayerUnavailable: markPlayerUnavailable,
    resumePosition: embed.startPosition,
    shellRef,
    videoId,
  });
  const togglePlaybackSpeed = () => {
    sendPlaybackRate(iframeRef.current, isDoubleSpeed ? 1 : 2);
    onTogglePlaybackSpeed();
  };
  const togglePlayback = () => {
    sendPlayerCommand(iframeRef.current, isPlaying ? 'pauseVideo' : 'playVideo');
    onPlaybackStateChange(!isPlaying);
  };
  const toggleNativeControls = () => {
    setHasStarted(false);
    setEmbed({ hasNativeControls: !hasNativeControls, isMuted, startPosition: currentTime });
  };
  const { t } = useTranslation();
  const [openPanel, setOpenPanel] = useState<'comments' | 'timecodes' | null>(null);
  const { preview } = useFeatureUseCases();
  const { result } = useYoutubeResource(videoId, !isPlayerUnavailable, preview.loadYoutubeTimecodes);
  const timecodes = result?.timecodes;
  const isCommentsOpen = openPanel === 'comments';
  const isTimecodesOpen = openPanel === 'timecodes';
  const parameters = new URLSearchParams({
    autoplay: '1',
    rel: '0',
    enablejsapi: '1',
  });
  if (!hasNativeControls) parameters.set('controls', '0');
  if (embed.isMuted) parameters.set('mute', '1');
  if (embed.startPosition !== null) {
    parameters.set('start', String(Math.floor(embed.startPosition)));
  }

  return (
    <TheaterPlayerShell
      title={title || t('preview.youtubePlayer')}
      isTheaterOpen={isTheaterOpen}
      onToggleTheater={onToggleTheater}
      shellRef={shellRef}
      aside={!isPlayerUnavailable && isCommentsOpen
        ? <YoutubeComments videoId={videoId} />
        : !isPlayerUnavailable && isTimecodesOpen
          ? <YoutubeTimecodes currentTime={currentTime} videoId={videoId} onSeek={seekTo} timecodes={timecodes ?? []} />
          : undefined}
      toolbar={!isPlayerUnavailable ? (
        <>
          {hasNativeControls && !isApiUnavailable ? (
            <PlayerToggle
              kind="youtube-controls"
              label={t('youtubeControls.hideNative')}
              isPressed
              onClick={toggleNativeControls}
            >
              YouTube
            </PlayerToggle>
          ) : null}
          {timecodes && timecodes.length > 0 ? (
            <PlayerToggle
              kind="timecodes"
              label={isTimecodesOpen ? t('youtubeTimecodes.hide') : t('youtubeTimecodes.show')}
              isPressed={isTimecodesOpen}
              controls={`youtube-timecodes-${videoId}`}
              onClick={() => setOpenPanel(isTimecodesOpen ? null : 'timecodes')}
              icon={<ClockIcon />}
            >
              {t('youtubeTimecodes.timecodes')}
            </PlayerToggle>
          ) : null}
          <PlayerSpeedToggle isDoubleSpeed={isDoubleSpeed} onClick={togglePlaybackSpeed} />
          <PlayerToggle
            kind="comments"
            label={isCommentsOpen ? t('youtubeComments.hide') : t('youtubeComments.show')}
            isPressed={isCommentsOpen}
            controls={`youtube-comments-${videoId}`}
            onClick={() => setOpenPanel(isCommentsOpen ? null : 'comments')}
            icon={<CommentsIcon />}
          >
            {t('youtubeComments.comments')}
          </PlayerToggle>
        </>
      ) : undefined}
    >
      {isPlayerUnavailable ? (
        <MediaError title={t('preview.youtubeEmbedUnavailable')} description={t('preview.youtubeEmbedError')}>
          <a
            href={`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`}
            target="_blank"
            rel="noreferrer"
          >
            {t('preview.watchOnYoutube')}<ExternalLinkMark />
          </a>
        </MediaError>
      ) : (
        <>
          <iframe
            key={String(hasNativeControls)}
            src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?${parameters}`}
            title={title || t('preview.youtubePlayer')}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            ref={iframeRef}
          />
          {!hasNativeControls && hasStarted ? (
            <YoutubePlayerControls
              currentTime={currentTime}
              duration={duration}
              isMuted={isMuted}
              isPlaying={isPlaying}
              timecodes={timecodes ?? []}
              onSeek={seekTo}
              onShowNativeControls={toggleNativeControls}
              onToggleMuted={toggleMuted}
              onTogglePlayback={togglePlayback}
            />
          ) : null}
        </>
      )}
    </TheaterPlayerShell>
  );
}
