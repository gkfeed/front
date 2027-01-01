import { useEffect, type RefObject } from 'react';

import {
  loadYoutubeIframeApi,
  type YoutubePlayer,
  type YoutubePlayerStateChangeEvent,
} from '../../services/youtubeIframeApi';

export function useYoutubePlayerConnection({
  canPersistRef,
  hasNativeControls,
  iframeRef,
  isDoubleSpeedRef,
  onApiUnavailable,
  onPlaybackStateChangeRef,
  onPlayerUnavailable,
  persistProgress,
  playerRef,
  resumePosition,
  sampleProgress,
  videoId,
}: {
  canPersistRef: { current: boolean };
  /** Changing the controls replaces the iframe, so the player has to reconnect. */
  hasNativeControls: boolean;
  iframeRef: RefObject<HTMLIFrameElement | null>;
  isDoubleSpeedRef: { current: boolean };
  onApiUnavailable: () => void;
  onPlaybackStateChangeRef: { current: (isPlaying: boolean) => void };
  onPlayerUnavailable: () => void;
  persistProgress: (force: boolean, player: YoutubePlayer) => void;
  playerRef: { current: YoutubePlayer | null };
  resumePosition: number | null;
  sampleProgress: (player: YoutubePlayer) => void;
  videoId: string;
}): void {
  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    let isDisposed = false;
    let isPlayerAttached = false;
    let readinessTimeout: number | undefined;
    // The API adds the player methods once the iframe is ready, so playerRef stays empty until then.
    let player: YoutubePlayer | null = null;

    const handleStateChange = (event: YoutubePlayerStateChangeEvent) => {
      if (isDisposed) return;
      // Buffering (3) interrupts playback without changing what the viewer asked for.
      if (event.data !== 3) onPlaybackStateChangeRef.current(event.data === 1);
      if (event.data === 1) {
        canPersistRef.current = true;
      }
      if (event.data === 0 || event.data === 2) {
        persistProgress(true, event.target);
      } else {
        sampleProgress(event.target);
      }
    };

    const attachPlayer = () => {
      if (isDisposed || isPlayerAttached) return;
      isPlayerAttached = true;
      void loadYoutubeIframeApi()
        .then((api) => {
          if (isDisposed || !iframe.isConnected) return;
          readinessTimeout = window.setTimeout(() => {
            if (!isDisposed) onPlayerUnavailable();
          }, 10_000);
          player = new api.Player(iframe, {
            events: {
              onError: () => {
                if (isDisposed) return;
                window.clearTimeout(readinessTimeout);
                onPlayerUnavailable();
              },
              onReady: ({ target }) => {
                if (isDisposed) return;
                window.clearTimeout(readinessTimeout);
                playerRef.current = target;
                target.setPlaybackRate(isDoubleSpeedRef.current ? 2 : 1);
                sampleProgress(target);
                // Playback that began before the API connected sends no state change.
                if (target.getPlayerState() === 1) handleStateChange({ data: 1, target });
                if (resumePosition !== null) {
                  target.seekTo(resumePosition, true);
                  target.playVideo();
                }
              },
              onStateChange: handleStateChange,
            },
          });
        })
        .catch(() => {
          // The custom controls need the API. YouTube's own controls work without it.
          if (!isDisposed) onApiUnavailable();
        });
    };

    iframe.addEventListener('load', attachPlayer);
    attachPlayer();
    return () => {
      isDisposed = true;
      window.clearTimeout(readinessTimeout);
      iframe.removeEventListener('load', attachPlayer);
      player?.destroy();
      playerRef.current = null;
    };
  }, [
    canPersistRef,
    hasNativeControls,
    iframeRef,
    isDoubleSpeedRef,
    onApiUnavailable,
    onPlaybackStateChangeRef,
    onPlayerUnavailable,
    persistProgress,
    playerRef,
    resumePosition,
    sampleProgress,
    videoId,
  ]);
}
