// @vitest-environment jsdom

import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { syncFeedItems, getFeedItemChanges } from '../services/feedItems';
import { snapshot, changes } from '../services/feedItems.test.utils';
import { deleteFeedItemById, getAllFeeds } from '../services/feeds';
import { getReviewStateStorageKey } from '../hooks/reviewStateStorage';
import { stubLocalStorage } from '../testUtils';
import { READER_ITEMS as ITEMS, renderReader, resetReaderPageTest } from './ReaderPage.test.utils';

vi.mock('../services/feeds');
vi.mock('../services/feedItems', async () => (await import('../services/feedItems.test.utils')).mockItemSync());
vi.mock('../state/useAuth', () => {
  const auth = { user: { id: 1, name: 'reader' } };
  return { useAuth: () => auth };
});

beforeEach(stubLocalStorage);
afterEach(resetReaderPageTest);

const NEW_ITEM = { ...ITEMS[0], feedId: 4, id: 12, title: 'New story' };

describe('ReaderPage background refresh', () => {
  it('keeps a revisited card and deletes that exact card after new items arrive', async () => {
    vi.mocked(syncFeedItems).mockResolvedValueOnce(snapshot(ITEMS));
    vi.mocked(getFeedItemChanges).mockResolvedValueOnce(changes()).mockResolvedValueOnce(changes([NEW_ITEM]));
    vi.mocked(deleteFeedItemById).mockResolvedValue();
    renderReader();

    expect(await screen.findByText('First story')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'a' });
    expect(await screen.findByText('Second story')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'a' });
    expect(await screen.findByText('First story')).toBeTruthy();
    const renderedCard = screen.getByRole('region', { name: 'Review view' });

    fireEvent.focus(window);
    await waitFor(() => expect(getFeedItemChanges).toHaveBeenCalledTimes(2));
    await screen.findByText('2 remaining');
    expect(screen.getByText('First story')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Review view' })).toBe(renderedCard);
    expect(screen.queryByText('New story')).toBeNull();

    fireEvent.keyDown(window, { key: 'd' });
    expect(await screen.findByText('New story')).toBeTruthy();
    expect(deleteFeedItemById).toHaveBeenCalledExactlyOnceWith(11, { id: 1, name: 'reader' });
    fireEvent.keyDown(window, { key: 'a' });
    expect(await screen.findByText('Second story')).toBeTruthy();
  });

  it.each(['web', 'rezka'].flatMap((type) => ['a', 'd'].map((key) => ({ type, key }))))(
    'keeps a $type card missing from an empty refresh until the user presses $key',
    async ({ type, key }) => {
      vi.mocked(getAllFeeds).mockResolvedValue([
        { id: 2, title: 'Source', type, url: 'https://example.com' },
      ]);
      vi.mocked(syncFeedItems).mockResolvedValueOnce(snapshot([ITEMS[0]]));
      vi.mocked(getFeedItemChanges).mockResolvedValueOnce(changes()).mockResolvedValueOnce(changes([], [ITEMS[0].id]));
      vi.mocked(deleteFeedItemById).mockResolvedValue();
      renderReader();

      expect(await screen.findByText('First story')).toBeTruthy();
      await act(async () => fireEvent.focus(window));
      await waitFor(() => expect(getFeedItemChanges).toHaveBeenCalledTimes(2));
      expect(screen.getByText('First story')).toBeTruthy();
      expect(screen.queryByText('You’re all caught up')).toBeNull();
      expect(screen.getByText('1 remaining')).toBeTruthy();

      fireEvent.keyDown(window, { key });
      expect(await screen.findByText('You’re all caught up')).toBeTruthy();
      if (key === 'd') {
        expect(deleteFeedItemById).toHaveBeenCalledExactlyOnceWith(11, { id: 1, name: 'reader' });
      } else {
        expect(deleteFeedItemById).not.toHaveBeenCalled();
      }
    },
  );

  it('keeps the visible card when an earlier restored item arrives on a later page', async () => {
    const storage = stubLocalStorage();
    storage.set(getReviewStateStorageKey('reader'), JSON.stringify({
      version: 1, pendingIds: [11, 10], revisitIds: [], keptItemIds: [],
    }));
    let publishProgress: ((items: typeof ITEMS) => boolean | void) | undefined;
    let finishLoad: ((items: typeof ITEMS) => void) | undefined;
    vi.mocked(syncFeedItems).mockImplementation((_user, _signal, onProgress) => {
      publishProgress = onProgress;
      return new Promise((resolve) => { finishLoad = (items) => resolve(snapshot(items)); });
    });
    vi.mocked(deleteFeedItemById).mockResolvedValue();
    renderReader();

    await waitFor(() => expect(syncFeedItems).toHaveBeenCalledOnce());
    act(() => publishProgress?.([ITEMS[1]]));
    expect(await screen.findByText('Second story')).toBeTruthy();
    act(() => publishProgress?.(ITEMS));
    expect(screen.getByText('Second story')).toBeTruthy();
    await act(async () => finishLoad?.(ITEMS));
    expect(screen.getByText('Second story')).toBeTruthy();
    expect(screen.queryByText('First story')).toBeNull();
    fireEvent.keyDown(window, { key: 'd' });
    expect(await screen.findByText('First story')).toBeTruthy();
    expect(deleteFeedItemById).toHaveBeenCalledExactlyOnceWith(10, { id: 1, name: 'reader' });
  });
});
