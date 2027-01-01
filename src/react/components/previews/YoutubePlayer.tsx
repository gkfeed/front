import { useCallback, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';

import { useYoutubeResource } from '../../hooks/useYoutubeResource';
import { ClockIcon, CommentsIcon, ExternalLinkMark } from '../Icons';
import { MediaError } from './MediaError';
import { useFeatureUseCases } from '../../state/featureUseCasesContext';

import { PlayerSpeedToggle, PlayerToggle, TheaterPlayerShell } from './TheaterPlayerShell';
import { YoutubeComments } from './YoutubeComments';
import { YoutubeTimecodes } from './YoutubeTimecodes';
import { useYoutubePlayerController } from './useYoutubePlayerController';
import { sendPlaybackRate } from './youtubePlayerProtocol';

type YoutubePlayerProps = {
  videoId: string;
  title: string;
  isTheaterOpen: boolean;
  isDoubleSpeed: boolean;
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
  resumePosition,
  onPlaybackStateChange,
  onToggleTheater,
  onTogglePlaybackSpeed,
  shellRef,
}: YoutubePlayerProps) {
  const [isPlayerUnavailable, setIsPlayerUnavailable] = useState(false);
  const markPlayerUnavailable = useCallback(() => setIsPlayerUnavailable(true), []);
  const { currentTime, iframeRef, seekTo } = useYoutubePlayerController({
    isDoubleSpeed,
    onPlaybackStateChange,
    onPlayerUnavailable: markPlayerUnavailable,
    resumePosition,
    shellRef,
    videoId,
  });
  const togglePlaybackSpeed = () => {
    sendPlaybackRate(iframeRef.current, isDoubleSpeed ? 1 : 2);
    onTogglePlaybackSpeed();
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
  if (resumePosition !== null) {
    parameters.set('start', String(Math.floor(resumePosition)));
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
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?${parameters}`}
          title={title || t('preview.youtubePlayer')}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          ref={iframeRef}
        />
      )}
    </TheaterPlayerShell>
  );
}
