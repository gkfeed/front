import { describe, expect, it, vi } from 'vitest';

import { createPreviewComposition } from './compositionRoot.js';
import type { PreviewConcurrencyLimiter } from './application/previewUseCases.js';
import type { PreviewUseCases } from './application/previewContracts.js';
import type { RequestExecutionContext } from './application/requestExecutionContext.js';

const context = {} as RequestExecutionContext;

describe('server composition root', () => {
  it('wires provider ports and the concurrency policy into application use cases', async () => {
    const ports: PreviewUseCases = {
      article: vi.fn().mockResolvedValue({
        url: 'https://example.com/article',
        title: 'Article',
        byline: null,
        excerpt: null,
        blocks: [{ type: 'paragraph', text: 'Body' }],
      }),
      openGraph: vi.fn().mockResolvedValue({ title: 'Story' }),
      liquipediaMatch: vi.fn().mockResolvedValue({ status: 'scheduled' }),
      tiktokMedia: vi.fn(),
      tiktokPlayback: vi.fn().mockResolvedValue({ videoUrl: 'https://v.tiktokcdn.com/video.mp4' }),
      tiktokComments: vi.fn().mockResolvedValue({ comments: [] }),
      youtubeComments: vi.fn().mockResolvedValue({ comments: [] }),
      youtubeChannel: vi.fn(),
      youtubeTimecodes: vi.fn().mockResolvedValue({ timecodes: [] }),
      redditPreviewImage: vi.fn().mockResolvedValue({
        body: new Uint8Array([1]),
        contentType: 'image/png',
      }),
      sasflixMedia: vi.fn(),
      vkVideoSource: vi.fn().mockResolvedValue({
        url: 'https://cdn.example/video.mp4',
        referer: 'https://vk.ru/',
      }),
      vkVideoStream: vi.fn(),
      hltvLiveIndex: vi.fn().mockResolvedValue({ eventIds: ['1'] }),
    };
    const limit = vi.fn((load: () => Promise<unknown>) => load()) as unknown as PreviewConcurrencyLimiter;
    const useCases = createPreviewComposition({ ports, limit });

    await expect(useCases.openGraph('https://example.com', context))
      .resolves.toEqual({ title: 'Story' });
    await expect(useCases.redditPreviewImage('https://example.com/image', context))
      .resolves.toEqual({ body: new Uint8Array([1]), contentType: 'image/png' });

    expect(ports.openGraph).toHaveBeenCalledWith('https://example.com', context);
    expect(ports.redditPreviewImage).toHaveBeenCalledWith('https://example.com/image', context);
    expect(limit).toHaveBeenCalledTimes(2);
  });
});
