import { useCallback, useRef, useState } from 'react';

export function useTheaterPlayerState(mediaId: string) {
  const [isPlayerOpen, setIsPlayerOpen] = useState(false);
  const [isTheaterOpen, setIsTheaterOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const playerRef = useRef<HTMLDivElement>(null);

  // Reset while rendering: an effect could run after a click on the new preview and discard it.
  const [currentMediaId, setCurrentMediaId] = useState(mediaId);
  if (currentMediaId !== mediaId) {
    setCurrentMediaId(mediaId);
    setIsPlayerOpen(false);
    setIsTheaterOpen(false);
  }

  const openPlayer = useCallback(() => {
    setIsPlayerOpen(true);
    setIsTheaterOpen(true);
  }, []);
  const toggleTheater = useCallback(() => setIsTheaterOpen((open) => !open), []);

  return { isPlayerOpen, isTheaterOpen, setIsTheaterOpen, triggerRef, playerRef, openPlayer, toggleTheater };
}
