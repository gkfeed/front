// @vitest-environment jsdom

import { cleanup, renderHook } from '@testing-library/react';
import { useLayoutEffect } from 'react';
import { afterEach, expect, it } from 'vitest';

import { useTheaterPlayerState } from './useTheaterPlayerState';

afterEach(cleanup);

it('keeps a player opened before passive effects run and closes it for new media', () => {
  const { result, rerender } = renderHook(({ mediaId }) => {
    const player = useTheaterPlayerState(mediaId);
    const { openPlayer } = player;
    // A click can arrive after the preview is painted but before its passive effects.
    useLayoutEffect(() => openPlayer(), [openPlayer]);
    return player;
  }, { initialProps: { mediaId: 'first' } });

  expect(result.current).toMatchObject({ isPlayerOpen: true, isTheaterOpen: true });

  rerender({ mediaId: 'second' });
  expect(result.current).toMatchObject({ isPlayerOpen: false, isTheaterOpen: false });
});
