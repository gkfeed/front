// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_REMOTE_PREVIEW } from '../domain/remotePreview';
import type { RemotePreview } from '../domain/feedItemCardContracts';
import type { FeedItem } from '../types';
import { prefetchStoryVideo } from './storyVideoPrefetch';

const story: FeedItem = {
  id: 1, feedId: 1, title: 'inst: author', text: '',
  link: 'https://upload.example.test/files/00000000-0000-4000-8000-000000000001',
};

afterEach(() => vi.restoreAllMocks());

describe('prefetchStoryVideo', () => {
  it('buffers a direct story silently and releases its network resource on cleanup', () => {
    const createElement = vi.spyOn(document, 'createElement');
    const load = vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
    const loadRemotePreview = vi.fn().mockResolvedValue(EMPTY_REMOTE_PREVIEW);
    const prefetch = prefetchStoryVideo(story, { loadRemotePreview }, 'show')!;
    const video = createElement.mock.results[0]!.value as HTMLVideoElement;

    expect(video.tagName).toBe('VIDEO');
    expect(video.src).toBe(story.link);
    expect(video.preload).toBe('metadata');
    expect(video.muted).toBe(true);
    expect(video.autoplay).toBe(false);
    expect(loadRemotePreview).not.toHaveBeenCalled();

    prefetch.dispose();
    expect(video.hasAttribute('src')).toBe(false);
    expect(load).toHaveBeenCalledOnce();
  });

  it('warms the image when an extensionless story is a photo', () => {
    const createElement = vi.spyOn(document, 'createElement');
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
    const setImageSrc = vi.spyOn(HTMLImageElement.prototype, 'src', 'set');
    const prefetch = prefetchStoryVideo(story, { loadRemotePreview: vi.fn() }, 'show')!;
    const video = createElement.mock.results[0]!.value as HTMLVideoElement;

    video.dispatchEvent(new Event('error'));

    expect(setImageSrc).toHaveBeenCalledExactlyOnceWith(story.link);
    prefetch.dispose();
  });

  it('does not buffer unrelated feeds or hidden NSFW stories', () => {
    const createElement = vi.spyOn(document, 'createElement');
    const loadRemotePreview = vi.fn();
    expect(prefetchStoryVideo({ ...story, title: 'News', link: 'https://example.com/movie.mp4' }, { loadRemotePreview }, 'show')).toBeUndefined();
    prefetchStoryVideo({ ...story, link: 'https://pornhub.com/movie.mp4' }, { loadRemotePreview }, 'hide')?.dispose();
    expect(createElement).not.toHaveBeenCalled();
    expect(loadRemotePreview).not.toHaveBeenCalled();
  });

  it('ignores late metadata after navigation and aborts its subscription', async () => {
    const createElement = vi.spyOn(document, 'createElement');
    let resolve!: (preview: RemotePreview) => void;
    const loadRemotePreview = vi.fn(() => new Promise<RemotePreview>((done) => { resolve = done; }));
    const prefetch = prefetchStoryVideo({ ...story, link: 'https://www.instagram.com/reel/abc123/' }, { loadRemotePreview }, 'show')!;
    expect(loadRemotePreview).toHaveBeenCalledOnce();
    const signal = loadRemotePreview.mock.calls[0] as unknown as [string, string, AbortSignal];
    prefetch.dispose();
    resolve(remoteVideo());
    await Promise.resolve();
    expect(signal[2].aborted).toBe(true);
    expect(createElement).not.toHaveBeenCalled();
  });

  it('buffers the video selected from remote metadata', async () => {
    const createElement = vi.spyOn(document, 'createElement');
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
    const loadRemotePreview = vi.fn().mockResolvedValue(remoteVideo());
    const prefetch = prefetchStoryVideo({ ...story, link: 'https://www.instagram.com/reel/abc123/' }, { loadRemotePreview }, 'show')!;
    await Promise.resolve();
    const video = createElement.mock.results[0]!.value as HTMLVideoElement;
    expect(video.src).toBe('https://example.com/story.mp4');
    prefetch.dispose();
  });

  it('hands off the same video once for the exact source and leaves its request alive', () => {
    const createElement = vi.spyOn(document, 'createElement');
    const load = vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
    const prefetch = prefetchStoryVideo(story, { loadRemotePreview: vi.fn() }, 'show')!;
    const video = createElement.mock.results[0]!.value as HTMLVideoElement;

    expect(prefetch.takeVideo(`${story.link}?different`)).toBeUndefined();
    expect(prefetch.takeVideo(story.link)).toBe(video);
    expect(prefetch.takeVideo(story.link)).toBeUndefined();
    prefetch.dispose();

    expect(video.src).toBe(story.link);
    expect(video.onerror).toBeNull();
    expect(load).not.toHaveBeenCalled();
  });
});

function remoteVideo(): RemotePreview {
  return { ...EMPTY_REMOTE_PREVIEW, openGraphPreview: {
    type: 'video', url: story.link, video: 'https://example.com/story.mp4',
    image: null, title: null, description: null, siteName: null, providerData: null,
  } };
}
