import { useEffect } from 'react';

export function useProgressAutosave(persistProgress: (force?: boolean) => void) {
  useEffect(() => {
    const persistWhenHidden = () => {
      if (document.visibilityState === 'hidden') persistProgress(true);
    };
    const persistOnPageHide = () => persistProgress(true);
    const progressTimer = window.setInterval(() => persistProgress(), 5000);
    window.addEventListener('pagehide', persistOnPageHide);
    document.addEventListener('visibilitychange', persistWhenHidden);
    return () => {
      window.clearInterval(progressTimer);
      window.removeEventListener('pagehide', persistOnPageHide);
      document.removeEventListener('visibilitychange', persistWhenHidden);
      persistProgress(true);
    };
  }, [persistProgress]);
}
