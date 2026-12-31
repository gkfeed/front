import { useEffect, useRef, useState } from 'react';

type Result = 'copied' | 'error';

/** Copies text and reports the latest result. Success clears itself after two seconds. */
export function useCopyFeedback() {
  const [feedback, setFeedback] = useState<{ text: string; result: Result } | null>(null);
  const latestAttempt = useRef<object | null>(null);

  useEffect(() => {
    if (feedback?.result !== 'copied') return undefined;
    const timer = window.setTimeout(() => setFeedback(null), 2_000);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  async function copy(text: string) {
    const attempt = {};
    latestAttempt.current = attempt;
    // A repeated copy keeps its check mark instead of flashing the usual label.
    setFeedback(current => current?.text === text && current.result === 'copied' ? current : null);
    let result: Result = 'copied';
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      result = 'error';
    }
    if (latestAttempt.current === attempt) setFeedback({ text, result });
  }

  function reset() {
    latestAttempt.current = null;
    setFeedback(null);
  }

  return {
    copy,
    reset,
    resultFor: (text: string) => feedback?.text === text ? feedback.result : undefined,
  };
}
