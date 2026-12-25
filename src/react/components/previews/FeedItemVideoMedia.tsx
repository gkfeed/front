import { useContext, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import type { LocalizedFeedItemPreview } from '../previewLocalization';
import { isAppleMobileDevice } from '../../domain/device';
import { isExtensionlessUrl, parseUrl } from '../../domain/feedItemUrls';
import { type SoundGestureLifecycle, useSoundGesture } from '../../hooks/useSoundGesture';
import { tikTokMediaProxy } from '../../services/tiktokMediaUrl';
import { useTikTokNormalization } from './useTikTokNormalization';
import { TikTokNormalizeButton } from './TikTokNormalizeButton';
import { tikTokDiagnostic, tikTokMediaDiagnostic } from '../../services/readerDiagnostics';
import { useHlsVideo } from './useHlsVideo';
import { MediaError, MediaWarningIcon } from './MediaError';
import { useGkUploadStory } from '../../hooks/useGkUploadStory';
import { releaseStoryVideo } from '../../services/storyVideoPrefetch';
import { StoryVideoContext } from './storyVideoContext';

type VideoPreview = LocalizedFeedItemPreview & { type: 'video' };
type TempfileFallback = 'none' | 'image' | 'error';

export function FeedItemVideoMedia({
  preview,
  isShortVideo,
  isTikTok,
  onPreviewError,
  overlay,
  diagnosticId,
  soundGesture: sharedSoundGesture,
}: {
  preview: VideoPreview;
  isShortVideo: boolean;
  isTikTok: boolean;
  onPreviewError: () => void;
  overlay?: ReactNode;
  diagnosticId?: string;
  soundGesture?: SoundGestureLifecycle;
}) {
  const { t } = useTranslation();
  const [aspectRatio, setAspectRatio] = useState<number | null>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const [playbackRate, setPlaybackRate] = useState(1);
  const upload = useGkUploadStory(isShortVideo && !isTikTok ? preview.src : null);
  const pendingUpload = upload?.type === 'pending';
  const [fallback, setTempfileFallback] = useState<TempfileFallback>('none');
  const tempfileFallback = fallback === 'error' || upload?.type === 'error' ? 'error'
    : upload?.type === 'image' ? 'image' : fallback;
  const [hlsFallbackSrc, setHlsFallbackSrc] = useState<string | null>(null);
  const [readySource, setReadySource] = useState<string | null>(null);
  const [slowMedia, setSlowMedia] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const storyVideoRef = useRef<{ src: string; video: HTMLVideoElement; reportedError: boolean }>(null);
  const takeStoryVideo = useContext(StoryVideoContext);
  const normalization = useTikTokNormalization(videoRef);
  const hasAutoAppliedDoubleSpeed = useRef(false);
  const localSoundGesture = useSoundGesture(isAppleMobileDevice(), preview.src);
  const soundGesture = sharedSoundGesture ?? localSoundGesture;
  const isHls = /\.m3u8(?:$|[?#])/i.test(preview.src) || hlsFallbackSrc === preview.src;
  const managesStoryVideo = Boolean(takeStoryVideo) && isShortVideo && !isTikTok
    && !pendingUpload && !isHls && tempfileFallback === 'none';
  useHlsVideo({ enabled: isHls, src: preview.src, videoRef, onFatalError: onPreviewError });

  // Reset before cached media can dispatch metadata for the new source.
  useLayoutEffect(() => {
    setAspectRatio(null);
    setDuration(null);
    setPlaybackRate(1);
    setTempfileFallback('none');
    setSlowMedia(false);
    hasAutoAppliedDoubleSpeed.current = false;
    if (videoRef.current) videoRef.current.playbackRate = 1;
  }, [preview.src]);

  useEffect(() => {
    if (!isTikTok || duration !== null) return;
    const timeout = window.setTimeout(onPreviewError, 15_000);
    return () => window.clearTimeout(timeout);
  }, [isTikTok, duration, onPreviewError]);

  useEffect(() => {
    if (!isTikTok || readySource === preview.src) return undefined;
    const timeout = window.setTimeout(() => setSlowMedia(true), 2_000);
    return () => window.clearTimeout(timeout);
  }, [isTikTok, preview.src, readySource]);

  const updateDuration = (video: HTMLVideoElement) => {
    const nextDuration = video.duration;
    const isLongTikTok = isTikTok && Number.isFinite(nextDuration) && nextDuration > 60;
    setDuration(Number.isFinite(nextDuration) && nextDuration > 0 ? nextDuration : null);
    if (!isTikTok) return;

    if (!isLongTikTok) {
      hasAutoAppliedDoubleSpeed.current = false;
      setPlaybackRate(1);
      if (video.playbackRate !== 1) video.playbackRate = 1;
      return;
    }

    if (!hasAutoAppliedDoubleSpeed.current) {
      hasAutoAppliedDoubleSpeed.current = true;
      setPlaybackRate(2);
      if (video.playbackRate !== 2) video.playbackRate = 2;
    }
  };

  const handlePreviewError = () => {
    // VK's proxy can return either MP4 or HLS for the same embed URL.
    if (!isHls && preview.src.startsWith('/bff/vk-video?')) {
      setHlsFallbackSrc(preview.src);
      return;
    }
    if (upload) {
      setTempfileFallback('error');
      return;
    }
    // Stories without a file extension can be photos.
    if (isShortVideo && !isTikTok && !preview.poster && isExtensionlessUrl(parseUrl(preview.src))) {
      setTempfileFallback('image');
      return;
    }
    onPreviewError();
  };

  const updateMetadata = (video: HTMLVideoElement) => {
    updateDuration(video);
    const { videoHeight, videoWidth } = video;
    if (videoHeight > 0 && videoWidth > 0) setAspectRatio(videoWidth / videoHeight);
  };
  const onStoryMetadata = useEffectEvent(updateMetadata);
  const onStoryReady = useEffectEvent(() => setReadySource(preview.src));
  const onStoryError = useEffectEvent(handlePreviewError);

  const mountStoryVideo = useEffectEvent((container: HTMLDivElement, src: string) => {
    const previous = storyVideoRef.current;
    const story = previous?.src === src ? previous : {
      src,
      video: takeStoryVideo?.(src) ?? document.createElement('video'),
      reportedError: false,
    };
    const { video } = story;
    storyVideoRef.current = story;
    videoRef.current = video;

    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    const metadata = () => onStoryMetadata(video);
    const ready = () => onStoryReady();
    const error = () => {
      if (story.reportedError) return;
      story.reportedError = true;
      onStoryError();
    };
    video.addEventListener('loadedmetadata', metadata, options);
    video.addEventListener('loadeddata', ready, options);
    video.addEventListener('playing', ready, options);
    video.addEventListener('error', error, options);
    video.controls = true;
    video.loop = true;
    video.playsInline = true;
    video.muted = soundGesture.isMuted;
    video.preload = 'auto';
    video.autoplay = true;
    if (video.parentElement !== container) container.prepend(video);
    // Setting src or calling load() on the adopted node would discard its buffer.
    if (!video.hasAttribute('src')) video.src = src;
    if (video.error) error();
    else {
      if (video.readyState >= HTMLMediaElement.HAVE_METADATA) metadata();
      if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) ready();
      void video.play().catch(() => undefined);
    }

    return () => {
      listeners.abort();
      if (videoRef.current === video) videoRef.current = null;
      queueMicrotask(() => {
        // Keep the node attached through React's synchronous effect replay.
        if (videoRef.current === video || !video.hasAttribute('src')) return;
        if (storyVideoRef.current === story) storyVideoRef.current = null;
        video.remove();
        releaseStoryVideo(video);
      });
    };
  });

  useLayoutEffect(() => {
    if (managesStoryVideo && previewRef.current) {
      return mountStoryVideo(previewRef.current, preview.src);
    }
  }, [managesStoryVideo, preview.src]);

  useLayoutEffect(() => {
    const video = videoRef.current;
    if (!managesStoryVideo || !video) return;
    video.muted = soundGesture.isMuted;
    video.setAttribute('aria-label', preview.alt);
    if (preview.poster) video.poster = preview.poster;
    else video.removeAttribute('poster');
  }, [managesStoryVideo, preview.alt, preview.poster, preview.src, soundGesture.isMuted]);

  return (
    <div
      ref={previewRef}
      className={[
        'reader-card__preview',
        'reader-card__preview--video',
        aspectRatio && !isShortVideo ? 'reader-card__preview--video-adaptive' : '',
        isShortVideo ? 'reader-card__preview--short-video' : '',
        isTikTok ? 'reader-card__preview--tiktok' : '',
        tempfileFallback === 'image' ? 'reader-card__preview--tempfile-image' : '',
      ].filter(Boolean).join(' ')}
      data-media-ready={readySource === preview.src}
      style={aspectRatio && !isShortVideo ? {
        '--reader-video-aspect-ratio': aspectRatio,
        aspectRatio,
      } as CSSProperties : undefined}
    >
      {tempfileFallback === 'error' ? (
        <MediaError title={t('preview.tempfileUnavailable')} description={t('preview.tempfileError')} icon={<MediaWarningIcon />}>
          <a href={preview.src} target="_blank" rel="noreferrer">
            {t('preview.openTemporaryLink')}
          </a>
        </MediaError>
      ) : tempfileFallback === 'image' ? (
        <img
          src={upload?.type === 'image' ? upload.url : preview.src}
          alt={t('preview.tempfileImage')}
          referrerPolicy="no-referrer"
          onLoad={(event) => {
            const { naturalHeight, naturalWidth } = event.currentTarget;
            if (naturalHeight > 0 && naturalWidth > 0) setAspectRatio(naturalWidth / naturalHeight);
            setReadySource(preview.src);
          }}
          onError={() => setTempfileFallback('error')}
        />
      ) : pendingUpload || managesStoryVideo ? null : (
        <video
          key={preview.src}
          ref={videoRef}
          src={isHls ? undefined : isTikTok ? tikTokMediaProxy(preview.src) : preview.src}
          poster={preview.poster}
          aria-label={preview.alt}
          autoPlay
          controls
          loop
          muted={soundGesture.isMuted}
          playsInline
          preload="auto"
          onLoadedData={(event) => { if (diagnosticId) tikTokMediaDiagnostic('visible-loadeddata', diagnosticId, event.currentTarget); setReadySource(preview.src); }}
          onPlaying={() => { if (diagnosticId) tikTokDiagnostic('visible-playing', diagnosticId); setReadySource(preview.src); }}
          onWaiting={() => { if (diagnosticId) tikTokDiagnostic('visible-waiting', diagnosticId); }}
          onLoadedMetadata={(event) => {
            if (diagnosticId) tikTokDiagnostic('visible-loadedmetadata', diagnosticId);
            updateMetadata(event.currentTarget);
          }}
          onDurationChange={(event) => updateDuration(event.currentTarget)}
          onRateChange={(event) => setPlaybackRate(event.currentTarget.playbackRate)}
          onError={() => { if (diagnosticId) tikTokDiagnostic('visible-media-error', diagnosticId); handlePreviewError(); }}
        />
      )}
      {isTikTok && slowMedia && readySource !== preview.src ? (
        <div className="reader-card__media-error reader-card__media-waiting" role="status">
          <strong>{t('preview.videoLoadingSlow')}</strong>
          {diagnosticId ? <a href={diagnosticId} target="_blank" rel="noreferrer">{t('reader.openOriginal')}</a> : null}
        </div>
      ) : null}
      {isTikTok && tempfileFallback === 'none' ? (
        <TikTokNormalizeButton enabled={normalization.enabled} onClick={normalization.toggle} />
      ) : null}
      {isTikTok && duration !== null && duration > 60 ? (
        <button
          type="button"
          className="reader-card__speed-toggle"
          aria-label={t('preview.doubleSpeed')}
          aria-pressed={playbackRate === 2}
          onClick={() => {
            const video = videoRef.current;
            if (video) video.playbackRate = video.playbackRate === 2 ? 1 : 2;
          }}
        >
          2×
        </button>
      ) : null}
      {!pendingUpload && tempfileFallback === 'none' && soundGesture.showPrompt ? (
        <button
          type="button"
          className="reader-card__sound-toggle"
          onClick={() => {
            soundGesture.enableSound();
            if (videoRef.current) {
              videoRef.current.muted = false;
              void videoRef.current.play().catch(() => undefined);
            }
          }}
        >
          {t('preview.sound')}
        </button>
      ) : null}
      {overlay}
    </div>
  );
}
