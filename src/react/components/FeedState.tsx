import type { ReactNode } from 'react';

type FeedStateProps = {
  title: string;
  message: string;
  kind: 'search' | 'error' | 'missing';
  /** Announce the title with the message when the message does not say what happened. */
  announceTitle?: boolean;
  children: ReactNode;
};

export function FeedState({ title, message, kind, announceTitle = false, children }: FeedStateProps) {
  const role = kind === 'search' ? undefined : 'alert';

  return (
    <div className={kind === 'error' ? 'feed-state feed-state--error' : 'feed-state'}>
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
      {announceTitle ? (
        <div className="feed-state__text" role={role}>
          <h2>{title}</h2>
          <p>{message}</p>
        </div>
      ) : (
        <>
          <h2>{title}</h2>
          <p role={role}>{message}</p>
        </>
      )}
      {children}
    </div>
  );
}
