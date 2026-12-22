import { describe, expect, it, vi } from 'vitest';

import { createPreviewUseCases, type PreviewConcurrencyLimiter } from './previewUseCases.js';
import { createPreviewUseCaseMocks } from './previewTestFixtures.js';
import type { RequestExecutionContext } from './requestExecutionContext.js';

const context = {} as RequestExecutionContext;

describe('preview use cases', () => {
  it('composes provider ports behind the application boundary', async () => {
    const ports = createPreviewUseCaseMocks({
      openGraph: vi.fn().mockResolvedValue({ type: 'open-graph' }),
      liquipediaMatch: vi.fn().mockResolvedValue({ type: 'liquipedia' }),
      tiktokComments: vi.fn().mockResolvedValue({ type: 'tiktok' }),
      youtubeComments: vi.fn().mockResolvedValue({ type: 'youtube' }),
      redditPreviewImage: vi.fn().mockResolvedValue({
        body: new Uint8Array([1, 2, 3]),
        contentType: 'image/jpeg',
      }),
      vkVideoSource: vi.fn().mockResolvedValue({
        url: 'https://cdn.example/video.mp4',
        referer: 'https://vk.ru/',
      }),
      hltvLiveIndex: vi.fn().mockResolvedValue({ eventIds: ['1'] }),
    });
    const useCases = createPreviewUseCases(ports);

    await expect(useCases.article('https://example.com/article', context))
      .resolves.toMatchObject({ title: 'Article' });
    await expect(useCases.openGraph('https://example.com', context))
      .resolves.toEqual({ type: 'open-graph' });
    await expect(useCases.liquipediaMatch('https://liquipedia.net', context))
      .resolves.toEqual({ type: 'liquipedia' });
    await expect(useCases.tiktokComments('https://tiktok.com/video', context))
      .resolves.toEqual({ type: 'tiktok' });
    await expect(useCases.youtubeComments('https://youtube.com/watch?v=video', context))
      .resolves.toEqual({ type: 'youtube' });
    await expect(useCases.youtubeTimecodes('https://youtube.com/watch?v=video', context))
      .resolves.toEqual({ timecodes: [] });
    await expect(useCases.redditPreviewImage('https://reddit.com/image', context))
      .resolves.toEqual({ body: new Uint8Array([1, 2, 3]), contentType: 'image/jpeg' });
    await expect(useCases.vkVideoSource('https://vk.ru/video_ext.php?oid=-1&id=2', context))
      .resolves.toEqual({ url: 'https://cdn.example/video.mp4', referer: 'https://vk.ru/' });
    await expect(useCases.hltvLiveIndex(context)).resolves.toEqual({ eventIds: ['1'] });

    expect(ports.article).toHaveBeenCalledWith('https://example.com/article', context);
    expect(ports.openGraph).toHaveBeenCalledWith('https://example.com', context);
    expect(ports.liquipediaMatch).toHaveBeenCalledWith('https://liquipedia.net', context);
    expect(ports.tiktokComments).toHaveBeenCalledWith('https://tiktok.com/video', context);
    expect(ports.youtubeComments).toHaveBeenCalledWith('https://youtube.com/watch?v=video', context);
    expect(ports.youtubeTimecodes).toHaveBeenCalledWith('https://youtube.com/watch?v=video', context);
    expect(ports.redditPreviewImage).toHaveBeenCalledWith('https://reddit.com/image', context);
    expect(ports.vkVideoSource).toHaveBeenCalledWith(
      'https://vk.ru/video_ext.php?oid=-1&id=2',
      context,
    );
    expect(ports.hltvLiveIndex).toHaveBeenCalledWith(context);
  });

  it('applies the concurrency policy around every provider port', async () => {
    const ports = createPreviewUseCaseMocks();
    const limit = vi.fn((load: () => Promise<unknown>) => load()) as unknown as PreviewConcurrencyLimiter;
    const useCases = createPreviewUseCases(ports, limit);

    await useCases.article('https://example.com/article', context);
    await useCases.openGraph('https://example.com', context);
    await useCases.liquipediaMatch('https://liquipedia.net', context);
    await useCases.tiktokComments('https://tiktok.com/video', context);
    await useCases.youtubeComments('https://youtube.com/watch?v=video', context);
    await useCases.youtubeTimecodes('https://youtube.com/watch?v=video', context);
    await useCases.redditPreviewImage('https://reddit.com/image', context);
    await useCases.vkVideoSource('https://vk.ru/video_ext.php?oid=-1&id=2', context);
    await useCases.hltvLiveIndex(context);

    expect(limit).toHaveBeenCalledTimes(9);
  });
});
