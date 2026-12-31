import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';

import '../../styles/state-message.css';

type StateMessageProps = {
  title: string;
  message: string;
  kind: 'search' | 'error' | 'missing';
  /** Take less room next to other content. */
  compact?: boolean;
  headingLevel?: 2 | 3;
  children: ReactNode;
};

/** The element that took focus from a button that went away on retry. */
let focusHolder: Element | null = null;

export function StateMessage({ title, message, kind, compact = false, headingLevel = 2, children }: StateMessageProps) {
  const root = useRef<HTMLDivElement>(null);
  const Heading = `h${headingLevel}` as const;

  // A retry replaces this message with a loading state. Keep the focus nearby
  // meanwhile and give it back to the button if the retry fails too.
  useLayoutEffect(() => {
    const element = root.current!;
    const holder = getFocusHolder(element);
    return () => {
      if (!holder || !element.contains(document.activeElement)) return;
      holder.focus({ preventScroll: true });
      focusHolder = holder;
      holder.addEventListener('blur', () => { focusHolder = null; }, { once: true });
    };
  }, []);

  // Runs after the route effects, which focus the page when the session status changes.
  useEffect(() => {
    if (focusHolder && focusHolder === document.activeElement && focusHolder === getFocusHolder(root.current!)) {
      root.current!.querySelector('button')?.focus();
    }
  }, []);

  return (
    <div ref={root} className={`state-message state-message--${kind}${compact ? ' state-message--compact' : ''}`}>
      <svg aria-hidden="true" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
        {kind === 'error' ? (
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7.5v5.5M12 16.5v.01" />
          </>
        ) : (
          <>
            <circle cx="10.5" cy="10.5" r="7.5" />
            <path d="m16 16 5 5M8 10.5h5" />
          </>
        )}
      </svg>
      <div className="state-message__text" role={kind === 'search' ? undefined : 'alert'}>
        <Heading className="state-message__title">{title}</Heading>
        <p className="state-message__message">{message}</p>
      </div>
      {children}
    </div>
  );
}

function getFocusHolder(element: Element): HTMLElement | null {
  const region = element.closest<HTMLElement>('details, [tabindex="-1"]');
  return region instanceof HTMLDetailsElement ? region.querySelector('summary') : region;
}
