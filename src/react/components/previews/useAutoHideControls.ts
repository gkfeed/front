import { useCallback, useEffect, useRef, useState } from 'react';

const HIDE_DELAY_MS = 2500;

/** Shows controls on activity and hides them when it stops. Paused controls stay visible. */
export function useAutoHideControls(isPlaying: boolean) {
  const [isActive, setIsActive] = useState(false);
  const timerRef = useRef<number | undefined>(undefined);

  const hide = useCallback(() => {
    window.clearTimeout(timerRef.current);
    setIsActive(false);
  }, []);
  const reveal = useCallback(() => {
    window.clearTimeout(timerRef.current);
    setIsActive(true);
    timerRef.current = window.setTimeout(() => setIsActive(false), HIDE_DELAY_MS);
  }, []);
  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  return { hide, isVisible: isActive || !isPlaying, reveal };
}
