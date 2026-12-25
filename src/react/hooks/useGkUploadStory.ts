import { useLayoutEffect, useState } from 'react';
import { acquireGkUploadStory, isGkUploadStory, type StoryMedia } from '../services/gkUploadStory';

export function useGkUploadStory(src: string | null) {
  const uploadSrc = src && isGkUploadStory(src) ? src : null;
  const [resolved, setResolved] = useState<{ src: string; media: StoryMedia } | null>(null);
  useLayoutEffect(() => {
    setResolved(null);
    if (!uploadSrc) return;
    const upload = acquireGkUploadStory(uploadSrc);
    let active = true;
    void upload.media.then((media) => {
      if (active) setResolved({ src: uploadSrc, media });
    });
    return () => {
      active = false;
      upload.release();
    };
  }, [uploadSrc]);
  if (!uploadSrc) return null;
  return resolved?.src === uploadSrc ? resolved.media : { type: 'pending' as const };
}
