import { useCallback, useEffect, useRef, useState } from 'react';

export function useTheaterPlayerState(mediaId: string) {
  const [isPlayerOpen, setIsPlayerOpen] = useState(false);
  const [isTheaterOpen, setIsTheaterOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const playerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setIsPlayerOpen(false);
    setIsTheaterOpen(false);
  }, [mediaId]);

  const openPlayer = useCallback(() => {
    setIsPlayerOpen(true);
    setIsTheaterOpen(true);
  }, []);
  const toggleTheater = useCallback(() => setIsTheaterOpen((open) => !open), []);

  return { isPlayerOpen, isTheaterOpen, setIsTheaterOpen, triggerRef, playerRef, openPlayer, toggleTheater };
}
