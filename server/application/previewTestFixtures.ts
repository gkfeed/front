import { vi } from 'vitest';

import type { PreviewUseCases } from './previewContracts.js';

export function createPreviewUseCaseMocks(overrides: Partial<PreviewUseCases> = {}): PreviewUseCases {
  return {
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
    tiktokComments: vi.fn().mockResolvedValue({
      comments: [],
      description: null,
      creatorName: null,
      creatorAvatarUrl: null,
    }),
    youtubeComments: vi.fn().mockResolvedValue({ comments: [] }),
    youtubeChannel: vi.fn().mockResolvedValue({
      channelId: 'UC5TRrMsWLy7flttFTyS-bOA',
      url: 'https://www.youtube.com/channel/UC5TRrMsWLy7flttFTyS-bOA/videos',
    }),
    youtubeTimecodes: vi.fn().mockResolvedValue({ timecodes: [] }),
    redditPreviewImage: vi.fn().mockResolvedValue({
      body: new Uint8Array([1, 2]),
      contentType: 'image/jpeg',
    }),
    sasflixMedia: vi.fn(),
    vkVideoSource: vi.fn().mockResolvedValue({
      url: 'https://cdn.example.com/video.mp4',
      referer: 'https://vk.ru/',
    }),
    vkVideoStream: vi.fn(),
    hltvLiveIndex: vi.fn().mockResolvedValue({ eventIds: ['2396948'] }),
    ...overrides,
  };
}
