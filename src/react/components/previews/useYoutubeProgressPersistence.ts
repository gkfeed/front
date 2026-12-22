import { useCallback, useEffect, useRef } from 'react';
import type { RefObject } from 'react';

import type { YoutubePlayer } from '../../services/youtubeIframeApi';
import { writeMediaProgress } from '../../services/mediaProgress';
import { useProgressAutosave } from './useProgressAutosave';

export function useYoutubeProgressPersistence({
  playerRef,
  resumePosition,
  videoId,
}: {
  playerRef: RefObject<YoutubePlayer | null>;
  resumePosition: number | null;
  videoId: string;
}) {
  const canPersistRef = useRef(resumePosition === null);
  const currentTimeRef = useRef<number | null>(resumePosition);
  const durationRef = useRef<number | null>(null);
  const lastPersistedAtRef = useRef(0);

  useEffect(() => {
    canPersistRef.current = resumePosition === null;
    currentTimeRef.current = resumePosition;
    durationRef.current = null;
    lastPersistedAtRef.current = 0;
  }, [resumePosition, videoId]);

  const sampleProgress = useCallback((player: YoutubePlayer): boolean => {
    const position = player.getCurrentTime();
    const duration = player.getDuration();
    if (!Number.isFinite(position) || !Number.isFinite(duration) || duration <= 0) return false;
    currentTimeRef.current = position;
    durationRef.current = duration;
    return true;
  }, []);

  const persistProgress = useCallback((force = false, player = playerRef.current) => {
    if (!canPersistRef.current || !player || !sampleProgress(player)) return;
    const position = currentTimeRef.current;
    const duration = durationRef.current;
    if (position === null || duration === null) return;
    const now = Date.now();
    if (!force && now - lastPersistedAtRef.current < 4000) return;
    writeMediaProgress('youtube', videoId, position, duration);
    lastPersistedAtRef.current = now;
  }, [playerRef, sampleProgress, videoId]);

  useProgressAutosave(persistProgress);

  return {
    canPersistRef,
    currentTimeRef,
    durationRef,
    persistProgress,
    sampleProgress,
  };
}
