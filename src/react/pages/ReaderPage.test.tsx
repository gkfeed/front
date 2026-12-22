// @vitest-environment jsdom

import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { syncFeedItems, getFeedItemChanges } from '../services/feedItems';
import { snapshot, changes } from '../services/feedItems.test.utils';
import { getReviewStateStorageKey } from '../hooks/reviewStateStorage';
import { deleteFeedItemById } from '../services/feeds';
import { createStatusError, stubLocalStorage } from '../testUtils';
import { READER_ITEMS as ITEMS, renderReader, resetReaderPageTest } from './ReaderPage.test.utils';

vi.mock('../services/feeds');
vi.mock('../services/feedItems', async () => (await import('../services/feedItems.test.utils')).mockItemSync());
vi.mock('../state/useAuth', () => {
  const auth = { user: { id: 1, name: 'reader' } };
  return { useAuth: () => auth };
});

beforeEach(stubLocalStorage);

afterEach(() => {
  resetReaderPageTest();
});

describe('ReaderPage', () => {
  it.each(['review', 'scroll'])('ignores the retained TikTok hide setting when its plugin is disabled in %s mode', async (view) => {
    vi.mocked(syncFeedItems).mockResolvedValue(snapshot([
      ...ITEMS,
      { id: 12, feedId: 4, link: 'https://www.tiktok.com/@creator/video/123', title: 'Disabled TikTok', text: '' },
    ]));
    renderReader(`/reader?view=${view}`, 'show', undefined, 'desc', true, new Set(['tiktok']));

    expect(await screen.findByRole('heading', { name: 'Disabled TikTok' })).toBeTruthy();
    expect(document.querySelector('iframe')).toBeNull();
    if (view === 'review') expect(screen.getByText('3 remaining')).toBeTruthy();
  });

  it('shows the shared authentication message and keeps retry for 403', async () => {
    vi.mocked(syncFeedItems)
      .mockRejectedValueOnce(createStatusError('forbidden', 403))
      .mockResolvedValueOnce(snapshot(ITEMS));
    renderReader();

    expect((await screen.findByRole('alert')).textContent).toContain('Your session has expired. Please sign in again.');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => expect(syncFeedItems).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('First story')).toBeTruthy();
  });

  it('keeps an item locally and advances without deleting it', async () => {
    vi.mocked(syncFeedItems).mockResolvedValue(snapshot(ITEMS));
    renderReader();

    expect(await screen.findByText('First story')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reset kept items' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /keep/i }));

    expect(await screen.findByText('Second story')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reset kept items' })).toBeTruthy();
    expect(deleteFeedItemById).not.toHaveBeenCalled();
    expect(screen.getByText('1 remaining')).toBeTruthy();
  });

  it('revisits kept items after all other items have been reviewed', async () => {
    const items = [
      ...ITEMS,
      { id: 9, feedId: 4, link: 'https://example.net/three', title: 'Third story', text: 'Third summary' },
    ];
    vi.mocked(syncFeedItems).mockResolvedValue(snapshot(items));
    renderReader();

    expect(await screen.findByText('First story')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /keep/i }));
    fireEvent.click(screen.getByRole('button', { name: /keep/i }));
    fireEvent.click(screen.getByRole('button', { name: /keep/i }));

    expect(await screen.findByText('First story')).toBeTruthy();
    expect(screen.getByText('3 remaining')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /keep/i }));
    fireEvent.click(screen.getByRole('button', { name: /keep/i }));
    fireEvent.click(screen.getByRole('button', { name: /keep/i }));

    expect(await screen.findByText('You’ve reviewed everything')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reset kept items' })).toBeTruthy();
  });

  it('waits for synchronization before declaring a partial review complete', async () => {
    let publishProgress: ((items: typeof ITEMS) => boolean | void) | undefined;
    let finishLoad: ((items: typeof ITEMS) => void) | undefined;
    vi.mocked(syncFeedItems).mockImplementation((_user, _signal, onProgress) => {
      publishProgress = onProgress;
      return new Promise((resolve) => { finishLoad = (items) => resolve(snapshot(items)); });
    });
    renderReader();

    await waitFor(() => expect(syncFeedItems).toHaveBeenCalledOnce());
    act(() => publishProgress?.([ITEMS[0]]));
    expect(await screen.findByText('First story')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /keep/i }));
    fireEvent.click(screen.getByRole('button', { name: /keep/i }));

    act(() => publishProgress?.(ITEMS));
    expect(screen.queryByText('You’ve reviewed everything')).toBeNull();
    expect(await screen.findByText('Second story')).toBeTruthy();

    await act(async () => finishLoad?.(ITEMS));
    expect(screen.getByText('Second story')).toBeTruthy();
  });

  it('restores the review queue after the page is reloaded', async () => {
    stubLocalStorage();
    const newItem = {
      id: 12,
      feedId: 4,
      link: 'https://example.net/new',
      title: 'New story',
      text: 'New summary',
    };
    vi.mocked(syncFeedItems)
      .mockResolvedValueOnce(snapshot(ITEMS))
      .mockResolvedValueOnce(snapshot([...ITEMS, newItem]));
    const firstRender = renderReader();

    expect(await screen.findByText('First story')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /keep/i }));
    firstRender.unmount();

    renderReader();

    await waitFor(() => expect(syncFeedItems).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('Second story')).toBeTruthy();
    expect(screen.queryByText('First story')).toBeNull();
    expect(screen.getByText('2 remaining')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /keep/i }));
    expect(await screen.findByText('New story')).toBeTruthy();
  });

  it('does not add partial snapshot cards to a restored queue', async () => {
    const storage = stubLocalStorage();
    const storageKey = getReviewStateStorageKey('reader');
    storage.set(storageKey, JSON.stringify({
      version: 1,
      pendingIds: [98, 96],
      revisitIds: [],
      keptItemIds: [],
    }));
    const makeItem = (id: number) => ({
      ...ITEMS[0],
      id,
      title: `Story ${id}`,
    });
    const firstPage = Array.from({ length: 10 }, (_, index) => makeItem(110 - index));
    const allItems = [
      ...firstPage,
      ...Array.from({ length: 6 }, (_, index) => makeItem(100 - index)),
    ];
    let publishProgress: ((items: typeof allItems) => boolean | void) | undefined;
    let finishLoad: ((items: typeof allItems) => void) | undefined;
    vi.mocked(syncFeedItems).mockImplementation((_user, _signal, onProgress) => {
      publishProgress = onProgress;
      return new Promise((resolve) => {
        finishLoad = (items) => resolve(snapshot(items));
      });
    });
    renderReader();

    await waitFor(() => expect(syncFeedItems).toHaveBeenCalledOnce());
    act(() => publishProgress?.(firstPage));
    expect(screen.queryByText('Story 110')).toBeNull();
    expect(storage.get(storageKey)).toContain('"pendingIds":[98,96]');

    act(() => publishProgress?.(allItems));
    expect(screen.queryByText('Story 110')).toBeNull();

    await act(async () => finishLoad?.(allItems));
    expect(await screen.findByText('Story 98')).toBeTruthy();
    await waitFor(() => expect(JSON.parse(storage.get(storageKey) ?? '')).toEqual({
      version: 1,
      itemOrder: 'desc',
      pendingIds: [98, 110, 109, 108, 107, 106, 105, 104, 103, 102, 101, 100, 99, 97, 96, 95],
      revisitIds: [],
      keptItemIds: [],
    }));
  });

  it('resets kept items and persists the empty kept state', async () => {
    const storage = stubLocalStorage();
    vi.mocked(syncFeedItems).mockResolvedValue(snapshot(ITEMS));
    renderReader();

    expect(await screen.findByText('First story')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /keep/i }));
    expect(await screen.findByText('Second story')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Reset kept items' }));

    expect(await screen.findByText('First story')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reset kept items' })).toBeNull();
    expect(JSON.parse(storage.get(getReviewStateStorageKey('reader')) ?? '')).toEqual({
      version: 1,
      itemOrder: 'desc',
      pendingIds: [11, 10],
      revisitIds: [],
      keptItemIds: [],
    });
    expect(syncFeedItems).toHaveBeenCalledOnce();
  });

  it('keeps the current card when a refresh finds several new items', async () => {
    stubLocalStorage();
    const newItems = [
      {
        id: 12,
        feedId: 4,
        link: 'https://example.net/new',
        title: 'New story',
        text: 'New summary',
      },
      {
        id: 13,
        feedId: 5,
        link: 'https://example.net/newest',
        title: 'Newest story',
        text: 'Newest summary',
      },
    ];
    vi.mocked(syncFeedItems)
      .mockResolvedValueOnce(snapshot(ITEMS))
      .mockResolvedValueOnce(snapshot([...ITEMS, ...newItems]));
    const firstRender = renderReader();

    expect(await screen.findByText('First story')).toBeTruthy();
    firstRender.unmount();

    renderReader();

    await waitFor(() => expect(syncFeedItems).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('First story')).toBeTruthy();
    expect(screen.queryByText('New story')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /keep/i }));
    expect(await screen.findByText('Newest story')).toBeTruthy();
  });

  it('keeps the current item with a', async () => {
    vi.mocked(syncFeedItems).mockResolvedValue(snapshot(ITEMS));
    renderReader();

    expect(await screen.findByText('First story')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'a' });

    expect(await screen.findByText('Second story')).toBeTruthy();
    expect(deleteFeedItemById).not.toHaveBeenCalled();
  });

  it('adds later cursor pages while keeping the current card stable', async () => {
    const firstPage = [
      { ...ITEMS[0], id: 20, title: 'Current page item' },
      { ...ITEMS[1], id: 19, title: 'Stable selected item' },
    ];
    const nextPageItem = { ...ITEMS[1], id: 18, title: 'Older cursor item' };
    let publishProgress: ((items: typeof firstPage) => boolean | void) | undefined;
    let finishLoad: ((items: typeof firstPage) => void) | undefined;
    vi.mocked(syncFeedItems).mockImplementation((_user, _signal, onProgress) => {
      publishProgress = onProgress;
      return new Promise((resolve) => {
        finishLoad = (items) => resolve(snapshot(items));
      });
    });
    renderReader();

    await waitFor(() => expect(syncFeedItems).toHaveBeenCalledOnce());
    act(() => publishProgress?.(firstPage));
    expect(await screen.findByText('Current page item')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /keep/i }));
    expect(await screen.findByText('Stable selected item')).toBeTruthy();

    act(() => publishProgress?.([...firstPage, nextPageItem]));
    expect(screen.getByText('Stable selected item')).toBeTruthy();
    expect(screen.queryByText('Current page item')).toBeNull();
    expect(screen.getByText('2 remaining')).toBeTruthy();

    await act(async () => finishLoad?.([...firstPage, nextPageItem]));
    expect(screen.getByText('Stable selected item')).toBeTruthy();
    expect(screen.getByText('2 remaining')).toBeTruthy();
  });

  it('queues received cursor cards when a later page fails', async () => {
    let publishProgress: ((items: typeof ITEMS) => boolean | void) | undefined;
    let failLoad: ((error: Error) => void) | undefined;
    vi.mocked(syncFeedItems).mockImplementation((_user, _signal, onProgress) => {
      publishProgress = onProgress;
      return new Promise((_resolve, reject) => {
        failLoad = reject;
      });
    });
    vi.mocked(deleteFeedItemById).mockResolvedValue();
    renderReader();

    await waitFor(() => expect(syncFeedItems).toHaveBeenCalledOnce());
    act(() => publishProgress?.([ITEMS[0]]));
    expect(await screen.findByText('First story')).toBeTruthy();

    act(() => publishProgress?.(ITEMS));
    expect(screen.queryByText('Second story')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /delete/i }));
    expect(screen.queryByText('You’ve reviewed everything')).toBeNull();
    expect(await screen.findByText('Second story')).toBeTruthy();

    await act(async () => failLoad?.(new Error('Later page failed')));

    expect(await screen.findByText('Second story')).toBeTruthy();
    expect(screen.getByText('1 remaining')).toBeTruthy();
  });

  it('keeps showing loading while an empty partial snapshot is still syncing', async () => {
    let publishProgress: ((items: typeof ITEMS) => boolean | void) | undefined;
    let finishLoad: ((items: typeof ITEMS) => void) | undefined;
    vi.mocked(syncFeedItems).mockImplementation((_user, _signal, onProgress) => {
      publishProgress = onProgress;
      return new Promise((resolve) => {
        finishLoad = (items) => resolve(snapshot(items));
      });
    });
    renderReader();

    await waitFor(() => expect(syncFeedItems).toHaveBeenCalledOnce());
    act(() => publishProgress?.([]));

    expect(screen.getByLabelText('Loading feed items')).toBeTruthy();
    expect(screen.queryByText('You’re all caught up')).toBeNull();

    await act(async () => finishLoad?.(ITEMS));
    expect(await screen.findByText('First story')).toBeTruthy();
  });

  it('keeps partial items visible and offers retry when a later cursor page fails', async () => {
    let publishProgress: ((items: typeof ITEMS) => boolean | void) | undefined;
    let failLoad: ((error: Error) => void) | undefined;
    vi.mocked(syncFeedItems).mockImplementation((_user, _signal, onProgress) => {
      publishProgress = onProgress;
      return new Promise((_resolve, reject) => {
        failLoad = reject;
      });
    });
    renderReader('/reader?view=scroll');

    await waitFor(() => expect(syncFeedItems).toHaveBeenCalledOnce());
    act(() => publishProgress?.(ITEMS));
    expect(await screen.findByText('First story')).toBeTruthy();

    await act(async () => failLoad?.(new Error('Later page failed')));

    expect(screen.getByText('First story')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('Could not load your feed items.');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('deletes the current item with d', async () => {
    vi.mocked(syncFeedItems).mockResolvedValue(snapshot(ITEMS));
    vi.mocked(deleteFeedItemById).mockResolvedValue();
    renderReader();

    expect(await screen.findByText('First story')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'd' });

    expect(await screen.findByText('Second story')).toBeTruthy();
    expect(deleteFeedItemById).toHaveBeenCalledWith(11, { id: 1, name: 'reader' });
  });

  it('does not act on the old arrow shortcuts', async () => {
    vi.mocked(syncFeedItems).mockResolvedValue(snapshot(ITEMS));
    renderReader();

    expect(await screen.findByText('First story')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    fireEvent.keyDown(window, { key: 'ArrowRight' });

    expect(screen.getByText('First story')).toBeTruthy();
    expect(screen.queryByText('Second story')).toBeNull();
    expect(deleteFeedItemById).not.toHaveBeenCalled();
  });

  it.each(['a', 'd'])('suspends the %s review shortcut while a theater dialog is open', async (key) => {
    vi.mocked(syncFeedItems).mockResolvedValue(snapshot([
      { id: 20, feedId: 4, link: 'https://twitch.tv/some_channel', title: 'Stream', text: '' },
      ITEMS[1],
    ]));
    vi.mocked(deleteFeedItemById).mockResolvedValue();
    renderReader();

    fireEvent.click(await screen.findByRole('button', { name: 'Play some_channel on Twitch' }));
    const control = screen.getByRole('button', { name: 'Show Twitch chat' });
    control.focus();
    fireEvent.keyDown(control, { key });

    expect(screen.getByRole('dialog', { name: 'some_channel Twitch player' })).toBeTruthy();
    expect(screen.queryByText('Second story')).toBeNull();
    expect(deleteFeedItemById).not.toHaveBeenCalled();

    fireEvent.keyDown(control, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.keyDown(window, { key });
    expect(await screen.findByText('Second story')).toBeTruthy();
  });

  it('switches to a continuous view of all feed items', async () => {
    vi.mocked(syncFeedItems).mockResolvedValue(snapshot(ITEMS));
    renderReader('/reader?view=scroll');

    expect(await screen.findByText('First story')).toBeTruthy();
    expect(await screen.findByText('Second story')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /keep/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /delete/i })).toBeNull();
  });

  it('shows review items in the selected order', async () => {
    vi.mocked(syncFeedItems).mockResolvedValue(snapshot(ITEMS));
    renderReader('/reader', 'blur', undefined, 'asc');

    expect(await screen.findByText('Second story')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /keep/i }));
    expect(await screen.findByText('First story')).toBeTruthy();
  });

  it.each(['complete', 'failed'])('waits to apply a changed saved order and resumes after %s synchronization', async (outcome) => {
    const storage = stubLocalStorage();
    storage.set(getReviewStateStorageKey('reader'), JSON.stringify({
      version: 1, itemOrder: 'desc', pendingIds: [11, 10], revisitIds: [], keptItemIds: [],
    }));
    let publishProgress!: NonNullable<Parameters<typeof syncFeedItems>[2]>;
    let finish!: (items: typeof ITEMS) => void;
    let fail!: (error: Error) => void;
    vi.mocked(syncFeedItems).mockImplementation((_user, _signal, onProgress) => {
      publishProgress = onProgress!;
      return new Promise((resolve, reject) => { finish = (items) => resolve(snapshot(items)); fail = reject; });
    });
    renderReader('/reader', 'show', undefined, 'asc');
    await waitFor(() => expect(syncFeedItems).toHaveBeenCalledOnce());
    act(() => publishProgress(ITEMS));
    expect(screen.getByRole('status', { name: 'Loading feed items' })).toBeTruthy();
    expect(screen.queryByText('You’ve reviewed everything')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'First story' })).toBeNull();

    await act(async () => {
      if (outcome === 'complete') finish(ITEMS);
      else fail(new Error('Later page failed'));
    });
    expect(await screen.findByRole('heading', { name: 'Second story' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'First story' })).toBeNull();
  });

  it('removes NSFW items from Review and the remaining count in hide mode', async () => {
    vi.mocked(syncFeedItems).mockResolvedValue(snapshot([
      {
        id: 9,
        feedId: 2,
        link: 'https://www.pornhub.com/view_video.php?viewkey=123',
        title: 'Hidden story',
        text: '',
      },
      ITEMS[1],
    ]));
    renderReader('/reader', 'hide');

    expect(await screen.findByText('Second story')).toBeTruthy();
    expect(screen.queryByText('Hidden story')).toBeNull();
    expect(screen.getByText('1 remaining')).toBeTruthy();
  });

  it('removes TikTok items from Review and the remaining count when hidden', async () => {
    vi.mocked(syncFeedItems).mockResolvedValue(snapshot([
      {
        id: 20,
        feedId: 4,
        link: 'https://www.tiktok.com/@creator/video/123',
        title: 'Hidden TikTok',
        text: '',
      },
      ITEMS[1],
    ]));
    renderReader('/reader', 'blur', undefined, 'desc', true);

    expect(await screen.findByText('Second story')).toBeTruthy();
    expect(screen.queryByText('Hidden TikTok')).toBeNull();
    expect(screen.getByText('1 remaining')).toBeTruthy();
  });

  it('offers focused mobile controls for short videos', async () => {
    vi.mocked(syncFeedItems).mockResolvedValue(snapshot([{
      id: 20,
      feedId: 4,
      link: 'https://www.tiktok.com/@creator/video/123',
      title: 'Short video',
      text: '',
    }]));
    renderReader();

    expect(await screen.findByLabelText('Review controls')).toBeTruthy();
    expect(screen.queryByLabelText('More review actions')).toBeNull();
    expect(screen.getByRole('button', { name: 'Keep item' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Delete item' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Scroll view' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Open original' })).toBeNull();
    expect(await screen.findAllByRole('button', { name: 'Show comments' })).toHaveLength(1);
  });

  it('can reload after reaching the end of the queue', async () => {
    vi.mocked(syncFeedItems).mockResolvedValueOnce(snapshot([]));
    vi.mocked(getFeedItemChanges).mockResolvedValueOnce(changes()).mockResolvedValueOnce(changes([ITEMS[0]]));
    renderReader();

    expect(await screen.findByText('You’re all caught up')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));

    await waitFor(() => expect(getFeedItemChanges).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('First story')).toBeTruthy();
  });

  it('check again adds fresh cards without resetting completed progress', async () => {
    const newItem = {
      id: 12,
      feedId: 4,
      link: 'https://example.net/new',
      title: 'New story',
      text: 'New summary',
    };
    vi.mocked(syncFeedItems).mockResolvedValueOnce(snapshot(ITEMS));
    vi.mocked(getFeedItemChanges).mockResolvedValueOnce(changes()).mockResolvedValueOnce(changes([newItem]));
    renderReader();

    expect(await screen.findByText('First story')).toBeTruthy();
    for (let index = 0; index < 4; index += 1) {
      fireEvent.click(screen.getByRole('button', { name: /keep/i }));
    }
    expect(await screen.findByText('You’ve reviewed everything')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));

    expect(await screen.findByText('New story')).toBeTruthy();
    expect(screen.getByText('1 remaining')).toBeTruthy();
    expect(screen.queryByText('First story')).toBeNull();
    expect(screen.queryByText('Second story')).toBeNull();
  });

  it('shows only the video name and channel copy for YouTube items', async () => {
    vi.mocked(syncFeedItems).mockResolvedValue(snapshot([{
      id: 20,
      feedId: 4,
      link: 'https://www.youtube.com/watch?v=abc123xyz',
      title: 'YT: Example Channel',
      text: 'Example video title',
    }]));
    renderReader();

    expect(await screen.findByRole('heading', { name: 'Example video title' })).toBeTruthy();
    expect(screen.getByText('Example Channel')).toBeTruthy();
    expect(screen.queryByText('Feed #4')).toBeNull();
    expect(screen.queryByText('youtube.com')).toBeNull();
    expect(screen.queryByText(/read original/i)).toBeNull();
  });
});
