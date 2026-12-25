export function isGkUploadStory(src: string): boolean {
  return /^https:\/\/upload\.gws\.freemyip\.com\/files\/[\da-f-]{36}(?:[?#]|$)/i.test(src);
}

type StoryMedia = { type: 'image'; url: string } | { type: 'video' } | { type: 'error' };

async function loadStory(src: string, signal: AbortSignal): Promise<StoryMedia> {
  const options = { signal, referrerPolicy: 'no-referrer' as const };
  // Keep native range playback for videos. GKUpload serves temporary files
  // with no-store, so probing the body as video would download photos twice.
  const head = await fetch(src, { ...options, method: 'HEAD' });
  if (!head.ok) return { type: 'error' };
  const mime = head.headers.get('content-type');
  if (mime?.startsWith('video/')) return { type: 'video' };
  if (!mime?.startsWith('image/')) return { type: 'error' };
  signal.throwIfAborted();
  const response = await fetch(src, options);
  if (!response.ok) return { type: 'error' };
  const blob = await response.blob();
  signal.throwIfAborted();
  return { type: 'image', url: URL.createObjectURL(blob) };
}

function startStory(src: string) {
  const controller = new AbortController();
  const media = loadStory(src, controller.signal).catch((): StoryMedia => ({ type: 'error' }));
  return { controller, media, users: 0 };
}

const active = new Map<string, ReturnType<typeof startStory>>();

// The preloader and visible card may overlap, including during Strict Mode replay.
export function acquireGkUploadStory(src: string) {
  const entry = active.get(src) ?? startStory(src);
  active.set(src, entry);
  entry.users++;
  void entry.media.then((media) => {
    // A failed speculative request must not poison the visible card.
    if (media.type === 'error' && active.get(src) === entry) active.delete(src);
  });
  return {
    media: entry.media,
    release() {
      if (--entry.users) return;
      queueMicrotask(() => {
        if (entry.users) return;
        if (active.get(src) === entry) active.delete(src);
        entry.controller.abort();
        void entry.media.then((media) => {
          if (media.type === 'image') URL.revokeObjectURL(media.url);
        });
      });
    },
  };
}

export type { StoryMedia };
