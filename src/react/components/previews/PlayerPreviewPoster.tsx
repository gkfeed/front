import type { ReactNode, ReactEventHandler, Ref } from 'react';

import type { LocalizedFeedItemPreview } from '../previewLocalization';

export function PlayerPreviewButton({ label, onClick, ref }: {
  label: string;
  onClick: () => void;
  ref: Ref<HTMLButtonElement>;
}) {
  return <button type="button" ref={ref} className="reader-card__preview-trigger" aria-label={label} onClick={onClick} />;
}

export function PlayerPreviewPoster({ preview, onError, onLoad, className = '', children }: {
  preview: LocalizedFeedItemPreview | null;
  onError: () => void;
  onLoad?: ReactEventHandler<HTMLImageElement>;
  className?: string;
  children?: ReactNode;
}) {
  if (!preview) return null;

  return (
    <div className={className ? `reader-card__preview ${className}` : 'reader-card__preview'}>
      <img src={preview.src} alt={preview.alt} referrerPolicy="no-referrer" onError={onError} onLoad={onLoad} />
      {children}
    </div>
  );
}
