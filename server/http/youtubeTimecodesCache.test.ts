import type { ServerResponse } from 'node:http';

import { expect, it, vi } from 'vitest';

import { createPreviewUseCaseMocks } from '../application/previewTestFixtures.js';
import { createBffResultCache } from './bffResultCache.js';
import { routeBffRequest } from './bffRouter.js';

it.each([
  ['an empty result for one minute', [], 60_000],
  ['chapters for five minutes', [{ title: 'Introduction', seconds: 0, thumbnailUrl: null }], 300_000],
])('caches %s', async (_name, timecodes, ttlMs) => {
  let timestamp = 1_000;
  const cache = createBffResultCache({ now: () => timestamp });
  const youtubeTimecodes = vi.fn().mockResolvedValue({ timecodes });
  const useCases = createPreviewUseCaseMocks({ youtubeTimecodes });
  const response = { writeHead: vi.fn(), end: vi.fn() } as unknown as ServerResponse;
  const url = new URL('http://localhost/bff/youtube-timecodes?url=https://www.youtube.com/watch?v=abc123xyz');
  const request = () => routeBffRequest(url, response, undefined, useCases, 'client', undefined, cache);

  await request();
  timestamp += ttlMs - 1;
  await request();
  expect(youtubeTimecodes).toHaveBeenCalledTimes(1);
  timestamp += 1;
  await request();
  expect(youtubeTimecodes).toHaveBeenCalledTimes(2);
});
