import type { ReactNode } from 'react';

export function MediaError({ title, description, children, icon, role = 'alert' }: {
  title: string;
  description?: string;
  children?: ReactNode;
  icon?: ReactNode;
  role?: 'alert' | 'status';
}) {
  return (
    <div className="reader-card__media-error" role={role}>
      {icon}
      <strong>{title}</strong>
      {description !== undefined && <span>{description}</span>}
      {children}
    </div>
  );
}

export function MediaWarningIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M12 3 2.8 19h18.4L12 3Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M12 8v5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="12" cy="16.5" r="1" fill="currentColor" />
    </svg>
  );
}
