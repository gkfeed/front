import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';

import '../../styles/state-message.css';

type StateMessageProps = {
  title: string;
  message: string;
  /** Take less room next to other content. */
  compact?: boolean;
  headingLevel?: 2 | 3;
  children?: ReactNode;
} & (
  | { kind: 'error' | 'missing' | 'done'; icon?: never; announce?: never }
  /** Set `announce` when the page has no other live region for the search results. */
  | { kind: 'search'; icon?: never; announce?: boolean }
  /** `icon` holds the shapes of a 24 by 24 outline icon. */
  | { kind: 'empty'; icon: ReactNode; announce?: never }
);

/** The element that took focus from a button that went away on retry. */
let focusHolder: Element | null = null;

export function StateMessage({ title, message, kind, icon, announce = false, compact = false, headingLevel = 2, children }: StateMessageProps) {
  const root = useRef<HTMLDivElement>(null);
  const isProblem = kind === 'error' || kind === 'missing';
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
  // A finished queue is not a failed retry, so it leaves the focus where it is.
  useEffect(() => {
    if (kind !== 'done' && focusHolder && focusHolder === document.activeElement && focusHolder === getFocusHolder(root.current!)) {
      root.current!.querySelector('button')?.focus();
    }
  }, [kind]);

  return (
    <div ref={root} className={`state-message state-message--${kind}${compact ? ' state-message--compact' : ''}`}>
      <svg aria-hidden="true" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin={kind === 'done' ? 'round' : undefined}>
        {kind === 'empty' ? icon : kind === 'error' ? (
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7.5v5.5M12 16.5v.01" />
          </>
        ) : kind === 'done' ? (
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="m8 12.5 2.75 2.75L16 9.5" />
          </>
        ) : (
          <>
            <circle cx="10.5" cy="10.5" r="7.5" />
            <path d="m16 16 5 5M8 10.5h5" />
          </>
        )}
      </svg>
      <div className="state-message__text" role={isProblem ? 'alert' : announce ? 'status' : undefined}>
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
