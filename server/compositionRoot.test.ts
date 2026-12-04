import { describe, expect, it, vi } from 'vitest';

import { createPreviewComposition } from './compositionRoot.js';
import type { PreviewConcurrencyLimiter } from './application/previewUseCases.js';
import { createPreviewUseCaseMocks } from './application/previewTestFixtures.js';
import type { RequestExecutionContext } from './application/requestExecutionContext.js';

const context = {} as RequestExecutionContext;

describe('server composition root', () => {
  it('wires provider ports and the concurrency policy into application use cases', async () => {
    const ports = createPreviewUseCaseMocks({
      redditPreviewImage: vi.fn().mockResolvedValue({
        body: new Uint8Array([1]),
        contentType: 'image/png',
      }),
    });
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
