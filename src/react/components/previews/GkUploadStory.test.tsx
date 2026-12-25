// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { prefetchStoryVideo } from '../../services/storyVideoPrefetch';
import { FeedItemVideoMedia } from './FeedItemVideoMedia';
import { StoryVideoContext } from './storyVideoContext';

const src = 'https://upload.gws.freemyip.com/files/00000000-0000-4000-8000-000000000001';
const item = { id: 1, feedId: 1, title: 'inst: story', text: '', link: src };
const head = (mime: string) => new Response(null, { headers: { 'Content-Type': mime } });

function showStory(takeVideo = vi.fn()) {
  return render(
    <StrictMode>
      <StoryVideoContext value={takeVideo}>
        <FeedItemVideoMedia preview={{ type: 'video', src, alt: 'Story' }}
          isShortVideo isTikTok={false} onPreviewError={vi.fn()} />
      </StoryVideoContext>
    </StrictMode>,
  );
}

afterEach(async () => {
  cleanup();
  await act(async () => {});
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('GKUpload stories', () => {
  it('shares a single photo download across prefetch and display and releases it on exit', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(head('image/jpeg')).mockResolvedValueOnce(new Response('photo'));
    vi.stubGlobal('fetch', fetch);
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:photo');
    const warm = prefetchStoryVideo(item, { loadRemotePreview: vi.fn() }, 'show')!;
    const view = showStory(vi.fn(warm.takeVideo));
    warm.dispose();
    expect((await screen.findByAltText('Image from temporary link')).getAttribute('src')).toBe('blob:photo');
    expect(view.container.querySelector('video')).toBeNull();
    expect(fetch.mock.calls.map(([, options]) => options.method ?? 'GET')).toEqual(['HEAD', 'GET']);
    expect(revoke).not.toHaveBeenCalled();
    view.unmount();
    await act(async () => {});
    expect(revoke).toHaveBeenCalledExactlyOnceWith('blob:photo');
  });

  it('aborts a skipped photo while its body is still loading', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(head('image/jpeg')).mockReturnValueOnce(new Promise(() => {}));
    vi.stubGlobal('fetch', fetch);
    const view = showStory();
    await act(async () => {});
    const signal = fetch.mock.calls[1]![1].signal;
    expect(signal.aborted).toBe(false);
    view.unmount();
    await Promise.resolve();
    expect(signal.aborted).toBe(true);
  });

  it('keeps native streaming and adopts the preloaded video', async () => {
    const fetch = vi.fn().mockResolvedValue(head('video/mp4'));
    vi.stubGlobal('fetch', fetch);
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
    const warm = prefetchStoryVideo(item, { loadRemotePreview: vi.fn() }, 'show')!;
    await act(async () => {});
    const take = vi.fn(warm.takeVideo);
    showStory(take);
    const video = await screen.findByLabelText('Story');
    expect(video).toBe(take.mock.results[0]!.value);
    expect(video.getAttribute('src')).toBe(src);
    expect(fetch).toHaveBeenCalledExactlyOnceWith(src, expect.objectContaining({ method: 'HEAD' }));
  });

  it('keeps the original link available for an expired file', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 404 })));
    showStory();
    expect((await screen.findByRole('link')).getAttribute('href')).toBe(src);
  });
});
