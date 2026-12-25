import { acquireGkUploadStory, isGkUploadStory } from './gkUploadStory';
import { analyzeFeedItem } from '../domain/feedItemAnalysis';
import { resolveFeedItemPreviewPolicy } from '../domain/feedItemPreviewPolicy';
import { isInstagramFeedItem } from '../domain/feedItemProviderPresentation';
import { isExtensionlessUrl, parseUrl } from '../domain/feedItemUrls';
import type { NsfwMode, RemotePreview } from '../domain/feedItemCardContracts';
import { EMPTY_REMOTE_PREVIEW } from '../domain/remotePreview';
import type { FeedItem } from '../types';
import type { prefetchFeedItem } from './previewPrefetch';

export type TakeStoryVideo = (src: string) => HTMLVideoElement | undefined;

export type StoryVideoPrefetch = {
  takeVideo: TakeStoryVideo;
  dispose: () => void;
};

export function releaseStoryVideo(video: HTMLVideoElement): void {
  video.removeAttribute('src');
  video.load();
}

// The shared preview loader deduplicates metadata with image/metadata prefetch.
export function prefetchStoryVideo(
  item: FeedItem,
  previewUseCases: Parameters<typeof prefetchFeedItem>[1],
  nsfwMode: NsfwMode,
  priority = 1,
): StoryVideoPrefetch | undefined {
  if (!isInstagramFeedItem(item)) return undefined;

  const controller = new AbortController();
  const providerView = analyzeFeedItem(item);
  let upload: ReturnType<typeof acquireGkUploadStory> | undefined;
  let video: HTMLVideoElement | undefined;
  let fallbackImage: HTMLImageElement | undefined;
  const stopWarming = () => {
    upload?.release();
    upload = undefined;
    fallbackImage?.removeAttribute('src');
    fallbackImage = undefined;
    const warmed = video;
    video = undefined;
    if (warmed) warmed.onerror = null;
    return warmed;
  };
  const warmVideo = (src: string) => {
    video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    // Metadata is enough to prepare the player without buffering an entire story.
    video.preload = 'metadata';
    // Extensionless imports can be photos. Warm the same image fallback used
    // by the visible player if the browser cannot decode them as video.
    video.onerror = () => {
      if (controller.signal.aborted || isGkUploadStory(src) || !isExtensionlessUrl(parseUrl(src))) return;
      fallbackImage = new Image();
      fallbackImage.referrerPolicy = 'no-referrer';
      fallbackImage.src = src;
    };
    video.src = src;
  };
  const warmPreview = (remotePreview: RemotePreview) => {
    const policy = resolveFeedItemPreviewPolicy({
      item, providerView, nsfwMode, remotePreview, previewFailures: 0,
    });
    const preview = policy.visiblePreview;
    if (!controller.signal.aborted && preview?.type === 'video' && video?.src !== preview.src) {
      const previous = stopWarming();
      if (previous) releaseStoryVideo(previous);
      if (isGkUploadStory(preview.src)) {
        const pending = acquireGkUploadStory(preview.src);
        upload = pending;
        void pending.media.then((media) => {
          if (upload === pending && media.type === 'video') warmVideo(preview.src);
        });
      } else {
        warmVideo(preview.src);
      }
    }
    return policy;
  };
  const policy = warmPreview(EMPTY_REMOTE_PREVIEW);
  if (policy.remoteRequest) {
    void previewUseCases.loadRemotePreview(item.link, policy.remoteRequest.source, controller.signal, priority)
      .then(warmPreview)
      .catch(() => undefined);
  }

  return {
    takeVideo(src) {
      if (video?.getAttribute('src') !== src) return undefined;
      controller.abort();
      // The visible player now owns this element, including its request and buffer.
      return stopWarming();
    },
    dispose() {
      controller.abort();
      const remaining = stopWarming();
      if (remaining) releaseStoryVideo(remaining);
    },
  };
}
