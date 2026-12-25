// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode, useLayoutEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FeedItemVideoMedia } from './FeedItemVideoMedia';
import { StoryVideoContext } from './storyVideoContext';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function CachedVideo({ src, duration, width, height }: { src: string; duration: number; width: number; height: number }) {
  useLayoutEffect(() => {
    const video = screen.getByLabelText('Cached video');
    Object.defineProperties(video, {
      duration: { configurable: true, value: duration },
      videoWidth: { configurable: true, value: width },
      videoHeight: { configurable: true, value: height },
    });
    video.dispatchEvent(new Event('loadedmetadata', { bubbles: true }));
  }, [duration, height, src, width]);
  return <FeedItemVideoMedia preview={{ type: 'video', src, alt: 'Cached video' }} isShortVideo={false} isTikTok onPreviewError={vi.fn()} />;
}

describe('video metadata lifecycle', () => {
  it('retains metadata that arrives before passive effects on mount and source changes', async () => {
    let view!: ReturnType<typeof render>;
    await act(async () => {
      view = render(<CachedVideo src="https://example.com/first.mp4" duration={167} width={720} height={1280} />);
    });
    const first = screen.getByLabelText('Cached video') as HTMLVideoElement;
    expect(first.closest('.reader-card__preview')?.getAttribute('style')).toContain('aspect-ratio: 0.5625');
    expect(screen.getByRole('button', { name: 'Double playback speed' }).getAttribute('aria-pressed')).toBe('true');
    expect(first.playbackRate).toBe(2);

    await act(async () => {
      view.rerender(<CachedVideo src="https://example.com/second.mp4" duration={30} width={1920} height={1080} />);
    });
    const second = screen.getByLabelText('Cached video') as HTMLVideoElement;
    expect(second).not.toBe(first);
    expect(second.closest('.reader-card__preview')?.getAttribute('style')).toContain('aspect-ratio: 1.7777777777777777');
    expect(screen.queryByRole('button', { name: 'Double playback speed' })).toBeNull();
    expect(second.playbackRate).toBe(1);
  });
});

describe('prefetched story playback', () => {
  const src = 'https://upload.example.test/files/00000000-0000-4000-8000-000000000001';

  it('adopts the same buffered element, keeps it through Strict Mode replay and unloads it on exit', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const load = vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
    const video = document.createElement('video');
    video.src = src;
    const setSrc = vi.spyOn(video, 'src', 'set');
    Object.defineProperty(video, 'readyState', { value: HTMLMediaElement.HAVE_CURRENT_DATA });
    const takeVideo = vi.fn().mockReturnValueOnce(video);
    const { unmount } = render(
      <StrictMode>
        <StoryVideoContext value={takeVideo}>
          <FeedItemVideoMedia preview={{ type: 'video', src, alt: 'Story' }}
            isShortVideo isTikTok={false} onPreviewError={vi.fn()} />
        </StoryVideoContext>
      </StrictMode>,
    );
    await act(async () => {});

    expect(takeVideo).toHaveBeenCalledExactlyOnceWith(src);
    expect(screen.getByLabelText('Story')).toBe(video);
    expect(video.closest('.reader-card__preview')?.getAttribute('data-media-ready')).toBe('true');
    expect(video.preload).toBe('auto');
    expect(video.controls && video.autoplay && video.loop && video.playsInline).toBe(true);
    expect(play).toHaveBeenCalled();
    expect(setSrc).not.toHaveBeenCalled();
    expect(load).not.toHaveBeenCalled();

    unmount();
    await Promise.resolve();
    expect(video.hasAttribute('src')).toBe(false);
    expect(load).toHaveBeenCalledOnce();
  });

  it('can play a story without a prefetch, then reports a media failure once', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
    const onPreviewError = vi.fn();
    const { unmount } = render(
      <StoryVideoContext value={() => undefined}>
        <FeedItemVideoMedia preview={{ type: 'video', src: `${src}.mp4`, alt: 'Story' }}
          isShortVideo isTikTok={false} onPreviewError={onPreviewError} />
      </StoryVideoContext>,
    );

    const video = screen.getByLabelText<HTMLVideoElement>('Story');
    expect(video.src).toBe(`${src}.mp4`);
    expect(video.closest('.reader-card__preview')?.getAttribute('data-media-ready')).toBe('false');
    fireEvent.loadedData(video);
    expect(video.closest('.reader-card__preview')?.getAttribute('data-media-ready')).toBe('true');
    fireEvent.error(video);
    fireEvent.error(video);
    expect(onPreviewError).toHaveBeenCalledOnce();
    unmount();
    await Promise.resolve();
  });
});
