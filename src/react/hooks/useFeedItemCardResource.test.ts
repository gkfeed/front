// @vitest-environment jsdom

import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { useLayoutEffect } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

import { makeOpenGraphPreview } from '../../../dev/previewTestFixtures';
import { getOpenGraphPreview } from '../services/openGraph';
import { clearPreviewCache } from '../services/previewQueue';
import { useFeedItemCardResource } from './useFeedItemCardResource';

vi.mock('../services/openGraph');

afterEach(() => {
  cleanup();
  clearPreviewCache();
  vi.resetAllMocks();
});

it('drops thumbnail failures when metadata loads but keeps an error from the new media', async () => {
  const link = 'https://www.reddit.com/r/example/comments/abc123/post/';
  let load!: (preview: ReturnType<typeof makeOpenGraphPreview>) => void;
  vi.mocked(getOpenGraphPreview).mockReturnValue(new Promise((resolve) => { load = resolve; }));
  const item = { id: 1, feedId: 2, link, title: 'Story', text: '' };

  const { result } = renderHook(() => {
    const resource = useFeedItemCardResource(item, true);
    const { openGraphPreview } = resource.input.remotePreview;
    const { onPreviewError } = resource.asyncState;
    useLayoutEffect(() => {
      // Media can fail after it is painted but before passive effects run.
      if (openGraphPreview) onPreviewError();
      // eslint-disable-next-line react-hooks/exhaustive-deps -- the callback changes on every render
    }, [openGraphPreview]);
    return resource;
  });

  act(() => {
    result.current.asyncState.onPreviewError();
    result.current.asyncState.onPreviewError();
  });
  expect(result.current.input.previewFailures).toBe(2);

  await waitFor(() => expect(getOpenGraphPreview).toHaveBeenCalled());
  await act(async () => load(makeOpenGraphPreview({ url: link, video: 'https://v.redd.it/video123' })));
  expect(result.current.input.previewFailures).toBe(1);
});
