import { beforeEach, describe, expect, it, vi } from 'vitest';

const requestPublicHttp = vi.hoisted(() => vi.fn());

vi.mock('../publicHttp.js', async (importOriginal) => ({
  ...await importOriginal<typeof import('../publicHttp.js')>(),
  requestPublicHttp,
}));

import { fetchOpenGraph } from './openGraph.js';
import { htmlResponse } from './openGraphTestFixtures.js';

beforeEach(() => {
  requestPublicHttp.mockReset();
});

describe('Instagram OpenGraph provider', () => {
  it.each([
    [false, 'photo'],
    [true, 'video'],
  ] as const)('ignores related videos when is_video is %s', async (isVideo, type) => {
    const data = {
      shortcode_media: { is_video: isVideo, display_url: 'https://example.org/A.jpg' },
      related: [{ is_video: true, video_url: 'https://example.org/B.mp4' }],
    };
    requestPublicHttp.mockImplementation(async (url: URL) => htmlResponse(
      `<script type="application/json">${JSON.stringify(data)}</script>`, url,
    ));

    await expect(fetchOpenGraph('https://www.instagram.com/p/DcZUpIItbZu/')).resolves.toMatchObject({
      type,
      image: 'https://example.org/A.jpg',
      video: null,
    });
  });

  it.each([
    ['/p/DcZUpIItbZu/', 'GraphVideo', true, 'video'],
    ['/p/DcZUpIItbZu/', 'GraphImage', false, 'photo'],
    ['/reel/DcZUpIItbZu/', 'GraphVideo', true, 'video'],
    ['/reels/DcZUpIItbZu/', 'GraphVideo', true, 'video'],
  ] as const)('detects %s %s media from the official embed data', async (
    pathname,
    typename,
    isVideo,
    type,
  ) => {
    const requestedUrl = new URL(`https://www.instagram.com${pathname}`);
    requestPublicHttp.mockImplementation(async (url: URL) => htmlResponse(`
      <meta property="og:image" content="https://example.com/poster.jpg">
      <script>window.__data = "{\\"shortcode_media\\":{\\"__typename\\":\\"${typename}\\",\\"is_video\\":${isVideo}${isVideo ? ',\\"video_url\\":\\"https://scontent.cdninstagram.com/video.mp4?token=example\\"' : ''}}}";</script>
    `, url));

    await expect(fetchOpenGraph(requestedUrl.href)).resolves.toMatchObject({
      url: requestedUrl.href,
      image: 'https://example.com/poster.jpg',
      type,
      video: isVideo ? 'https://scontent.cdninstagram.com/video.mp4?token=example' : null,
    });
    expect(requestPublicHttp.mock.calls[0]?.[0].href).toBe(
      `https://www.instagram.com/${pathname.startsWith('/reels/') ? 'reel' : pathname.split('/')[1]}/DcZUpIItbZu/embed/`,
    );
  });
});
