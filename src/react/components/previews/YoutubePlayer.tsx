import { useCallback, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';

import { useYoutubeResource } from '../../hooks/useYoutubeResource';
import { useFeatureUseCases } from '../../state/useFeatureUseCases';

import { TheaterPlayerShell } from './TheaterPlayerShell';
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
          {timecodes && timecodes.length > 0 ? <button
            type="button"
            className="reader-card__timecodes-toggle"
            aria-label={isTimecodesOpen ? t('youtubeTimecodes.hide') : t('youtubeTimecodes.show')}
            aria-pressed={isTimecodesOpen}
            aria-controls={`youtube-timecodes-${videoId}`}
            onClick={() => setOpenPanel((panel) => panel === 'timecodes' ? null : 'timecodes')}
          >
            <span aria-hidden="true">⌁</span>
            {t('youtubeTimecodes.timecodes')}
          </button> : null}
          <button
            type="button"
            className="reader-card__speed-toggle"
            aria-label={t('preview.playbackSpeed', { speed: isDoubleSpeed ? '2x' : '1x' })}
            aria-pressed={isDoubleSpeed}
            onClick={togglePlaybackSpeed}
          >
            {isDoubleSpeed ? '2x' : '1x'}
          </button>
          <button
            type="button"
            className="reader-card__comments-toggle"
            aria-label={isCommentsOpen ? t('youtubeComments.hide') : t('youtubeComments.show')}
            aria-pressed={isCommentsOpen}
            aria-controls={`youtube-comments-${videoId}`}
            onClick={() => setOpenPanel((panel) => panel === 'comments' ? null : 'comments')}
          >
            <span aria-hidden="true">☰</span>
            {t('youtubeComments.comments')}
          </button>
        </>
      ) : undefined}
    >
      {isPlayerUnavailable ? (
        <div className="reader-card__media-error" role="alert">
          <strong>{t('preview.youtubeEmbedUnavailable')}</strong>
          <span>{t('preview.youtubeEmbedError')}</span>
          <a
            href={`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`}
            target="_blank"
            rel="noreferrer"
          >
            {t('preview.watchOnYoutube')} <span aria-hidden="true">↗</span>
          </a>
        </div>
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
