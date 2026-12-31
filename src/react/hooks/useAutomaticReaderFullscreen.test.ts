// @vitest-environment jsdom

import { cleanup, renderHook } from '@testing-library/react';
import { useLayoutEffect } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

import { setFallbackFullscreen } from '../platform/readerFullscreen';
import { useAutomaticReaderFullscreen } from './useAutomaticReaderFullscreen';

afterEach(() => {
  cleanup();
  setFallbackFullscreen(false);
  vi.restoreAllMocks();
});

it('picks up a resize between render and the fullscreen effect subscription', () => {
  const width = vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(1024);
  const container = document.body.appendChild(document.createElement('main'));

  const { result } = renderHook(() => {
    const fullscreen = useAutomaticReaderFullscreen({ itemId: 1, shouldEnterAutomatically: true });
    useLayoutEffect(() => {
      width.mockReturnValue(390);
      window.dispatchEvent(new Event('resize'));
    }, []);
    return fullscreen;
  }, { container });

  expect(result.current).toBe(true);
});
