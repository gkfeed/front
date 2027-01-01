import { useCallback, useEffect, useRef, useState } from 'react';

import { readMediaProgress } from '../../services/mediaProgress';
import { useTheaterDialog } from './useTheaterDialog';
import { useTheaterPlayerState } from './useTheaterPlayerState';
import { sendPlayerCommand } from './youtubePlayerProtocol';

export function useYoutubePreviewSession(videoId: string) {
  const player = useTheaterPlayerState(videoId);
  const { playerRef, isTheaterOpen, setIsTheaterOpen, triggerRef } = player;
  const [isDoubleSpeed, setIsDoubleSpeed] = useState(true);
  const [resumeProgress, setResumeProgress] = useState(() => readMediaProgress('youtube', videoId));
  const [isPlaying, setIsPlaying] = useState(true);
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  useEffect(() => {
    setIsDoubleSpeed(true);
    const nextResumeProgress = readMediaProgress('youtube', videoId);
    setResumeProgress(nextResumeProgress);
    isPlayingRef.current = true;
    setIsPlaying(true);
  }, [videoId]);

  const handlePlaybackChange = useCallback((nextIsPlaying: boolean) => {
    isPlayingRef.current = nextIsPlaying;
    setIsPlaying(nextIsPlaying);
  }, []);
  const handleTheaterKeyDown = useCallback((event: KeyboardEvent) => {
    if (event.key !== ' ' && event.code !== 'Space') return false;
    const target = event.target instanceof Element ? event.target : document.activeElement;
    if (target?.closest('a[href], button, input, select, textarea, [role="button"], [role="textbox"]')
      || (target instanceof HTMLElement && target.isContentEditable)) return false;
    const iframe = playerRef.current?.querySelector<HTMLIFrameElement>('iframe') ?? null;
    if (document.activeElement === iframe) return false;
    event.preventDefault();
    const nextIsPlaying = !isPlayingRef.current;
    handlePlaybackChange(nextIsPlaying);
    sendPlayerCommand(iframe, nextIsPlaying ? 'playVideo' : 'pauseVideo');
    return true;
  }, [handlePlaybackChange, playerRef]);

  useTheaterDialog({
    isOpen: isTheaterOpen,
    onKeyDown: handleTheaterKeyDown,
    onOpenChange: setIsTheaterOpen,
    playerRef,
    triggerRef,
  });

  return {
    ...player,
    isDoubleSpeed,
    isPlaying,
    resumeProgress,
    resumePosition: resumeProgress?.position ?? null,
    handlePlaybackChange,
    togglePlaybackSpeed: useCallback(() => {
      setIsDoubleSpeed((currentSpeed) => !currentSpeed);
    }, []),
  };
}
