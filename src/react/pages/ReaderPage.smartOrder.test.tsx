// @vitest-environment jsdom

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { syncFeedItems } from '../services/feedItems';
import { snapshot } from '../services/feedItems.test.utils';
import {
  AUTOMATIC_FEED_PRIORITIZATION_ENABLED_STORAGE_KEY,
  FeedPriorityProvider,
} from '../state/FeedPriorityProvider';
import { VIEWED_THRESHOLD_KEY } from '../state/viewedThreshold';
import { getFeedDecisionsStorageKey } from '../state/useFeedDecisions';
import { deleteFeedItemById, getAllFeeds } from '../services/feeds';
import { stubLocalStorage } from '../testUtils';
import { resetReaderPageTest } from './ReaderPage.test.utils';
import { ReaderPage } from './ReaderPage';

vi.mock('../services/feeds');
vi.mock('../services/feedItems', async () => (await import('../services/feedItems.test.utils')).mockItemSync());
vi.mock('../state/useAuth', () => {
  const auth = { user: { id: 1, name: 'reader' } };
  return { useAuth: () => auth };
});

beforeEach(stubLocalStorage);

afterEach(resetReaderPageTest);

function renderSmartReader() {
  render(
    <MemoryRouter initialEntries={['/reader']}>
      <FeedPriorityProvider><ReaderPage /></FeedPriorityProvider>
    </MemoryRouter>,
  );
}

describe('ReaderPage smart order', () => {
  it('waits for source types and reviews older stories and live events before regular posts', async () => {
    let resolveFeeds!: (feeds: Awaited<ReturnType<typeof getAllFeeds>>) => void;
    vi.mocked(getAllFeeds).mockReturnValue(new Promise((resolve) => { resolveFeeds = resolve; }));
    vi.mocked(syncFeedItems).mockResolvedValue(snapshot([
      { id: 30, feedId: 3, link: '', title: 'Regular post', text: '' },
      { id: 20, feedId: 2, link: '', title: 'Expiring story', text: '' },
      { id: 10, feedId: 1, link: 'https://www.twitch.tv/channel', title: 'Live stream', text: '' },
    ]));
    renderSmartReader();
    await waitFor(() => expect(syncFeedItems).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: /keep/i })).toBeNull();
    resolveFeeds([{ id: 2, type: 'stories', title: 'Stories', url: '' }]);

    expect(await screen.findByText('Expiring story')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /keep/i }));
    expect(await screen.findByText('Live stream')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /keep/i }));
    expect(await screen.findByText('Regular post')).toBeTruthy();
  });

  it.each([true, false])('continues a live source on quick Delete and skips it on Keep with automatic ordering %s', async (automatic) => {
    const storage = stubLocalStorage();
    storage.set(AUTOMATIC_FEED_PRIORITIZATION_ENABLED_STORAGE_KEY, String(automatic));
    vi.mocked(getAllFeeds).mockResolvedValue([
      { id: 1, type: 'stories', title: 'First user', url: '' },
      { id: 2, type: 'stories', title: 'Second user', url: '' },
    ]);
    vi.mocked(syncFeedItems).mockResolvedValue(snapshot([
      { id: 35, feedId: 1, link: '', title: 'First user story one', text: '' },
      { id: 34, feedId: 2, link: '', title: 'Second user story one', text: '' },
      { id: 33, feedId: 3, link: '', title: 'Regular post', text: '' },
      { id: 32, feedId: 1, link: '', title: 'First user story two', text: '' },
      { id: 31, feedId: 2, link: '', title: 'Second user story two', text: '' },
    ]));
    vi.mocked(deleteFeedItemById).mockResolvedValue(undefined);
    renderSmartReader();

    expect(await screen.findByText('First user story one')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /delete/i }));
    expect(await screen.findByText('First user story two')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /keep/i }));
    expect(await screen.findByText('Second user story one')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /keep/i }));
    expect(await screen.findByText('Regular post')).toBeTruthy();
  });

  it('orders review items by how their feeds were reviewed', async () => {
    const storage = stubLocalStorage();
    const items = [
      { id: 22, feedId: 5, link: 'https://example.com/low', title: 'Kept source', text: '' },
      { id: 21, feedId: 6, link: 'https://example.com/high', title: 'Viewed source', text: '' },
    ];
    storage.set(getFeedDecisionsStorageKey('reader'), JSON.stringify([
      { itemId: 1, feedId: 5, kept: true },
      { itemId: 2, feedId: 5, kept: true },
      { itemId: 3, feedId: 6, kept: false, activeMs: 10_000, viewedThresholdMs: 10_000 },
    ]));
    vi.mocked(syncFeedItems).mockResolvedValue(snapshot(items));
    renderSmartReader();

    expect(await screen.findByText('Viewed source')).toBeTruthy();
    expect(screen.queryByText('Kept source')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /keep/i }));
    expect(await screen.findByText('Kept source')).toBeTruthy();

    await waitFor(() => expect(JSON.parse(storage.get(getFeedDecisionsStorageKey('reader')) ?? '[]')).toContainEqual({
      itemId: 21, feedId: 6, kept: true, activeMs: expect.any(Number), viewedThresholdMs: 20_000, decidedAt: expect.any(Number),
    }));
  });

  it('switches to the highest ranked other source after viewing and stays there on quick Delete', async () => {
    const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
    const storage = stubLocalStorage();
    storage.set(VIEWED_THRESHOLD_KEY, '10');
    storage.set(getFeedDecisionsStorageKey('reader'), JSON.stringify([
      { itemId: 1, feedId: 6, kept: false, activeMs: 20_000 },
      { itemId: 2, feedId: 6, kept: false, activeMs: 20_000 },
      { itemId: 3, feedId: 5, kept: false, activeMs: 20_000 },
    ]));
    vi.mocked(syncFeedItems).mockResolvedValue(snapshot([
      { id: 36, feedId: 4, link: '', title: 'Newest but lowest priority', text: '' },
      { id: 35, feedId: 6, link: '', title: 'Preferred first', text: '' },
      { id: 34, feedId: 6, link: '', title: 'Preferred second', text: '' },
      { id: 33, feedId: 6, link: '', title: 'Preferred third', text: '' },
      { id: 32, feedId: 5, link: '', title: 'Other first', text: '' },
      { id: 31, feedId: 5, link: '', title: 'Other second', text: '' },
    ]));
    vi.mocked(deleteFeedItemById).mockResolvedValue(undefined);
    renderSmartReader();

    expect(await screen.findByText('Preferred first')).toBeTruthy();
    clock.mockReturnValue(10_000);
    fireEvent.click(screen.getByRole('button', { name: /delete/i }));
    expect(await screen.findByText('Other first')).toBeTruthy();
    clock.mockReturnValue(19_999);
    fireEvent.click(screen.getByRole('button', { name: /delete/i }));
    expect(await screen.findByText('Other second')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /delete/i }));
    // Sources alternate, so the unseen source goes before another preferred item.
    expect(await screen.findByText('Newest but lowest priority')).toBeTruthy();

    await waitFor(() => expect(JSON.parse(storage.get(getFeedDecisionsStorageKey('reader')) ?? '[]'))
      .toContainEqual({ itemId: 32, feedId: 5, kept: false, activeMs: 9999, viewedThresholdMs: 10_000, decidedAt: expect.any(Number) }));
  });

  it('does not use past decisions when automatic prioritization is disabled', async () => {
    const storage = stubLocalStorage();
    storage.set(AUTOMATIC_FEED_PRIORITIZATION_ENABLED_STORAGE_KEY, 'false');
    storage.set(getFeedDecisionsStorageKey('reader'), JSON.stringify([
      { itemId: 1, feedId: 5, kept: false, activeMs: 0 },
      { itemId: 2, feedId: 6, kept: false, activeMs: 20_000 },
    ]));
    vi.mocked(syncFeedItems).mockResolvedValue(snapshot([
      { id: 22, feedId: 5, link: 'https://example.com/newer', title: 'Newer item', text: '' },
      { id: 21, feedId: 6, link: 'https://example.com/older', title: 'Older item', text: '' },
    ]));
    renderSmartReader();

    expect(await screen.findByText('Newer item')).toBeTruthy();
    expect(screen.queryByText('Older item')).toBeNull();
  });

  it('ignores feed weights saved by the former manual prioritization', async () => {
    const storage = stubLocalStorage();
    storage.set('gkfeed.feedPriorities.v1', JSON.stringify({ 6: 99 }));
    vi.mocked(syncFeedItems).mockResolvedValue(snapshot([
      { id: 22, feedId: 5, link: 'https://example.com/newer', title: 'Newer item', text: '' },
      { id: 21, feedId: 6, link: 'https://example.com/older', title: 'Older item', text: '' },
    ]));
    renderSmartReader();

    expect(await screen.findByText('Newer item')).toBeTruthy();
    expect(screen.queryByText('Older item')).toBeNull();
  });
});
