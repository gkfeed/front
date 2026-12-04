import type { ReactNode, ReactEventHandler } from 'react';

import type { LocalizedFeedItemPreview } from '../previewLocalization';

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
