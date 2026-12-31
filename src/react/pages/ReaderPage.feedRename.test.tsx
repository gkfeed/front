// @vitest-environment jsdom

import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { ApiError } from '../services/apiClient';
import { syncFeedItems } from '../services/feedItems';
import { snapshot } from '../services/feedItems.test.utils';
import { removeCachedFeedItem } from '../services/feedItemsCache';
import { deleteFeedItemById, getAllFeeds, updateFeedUrl } from '../services/feeds';
import { stubLocalStorage } from '../testUtils';
import { renderReader, resetReaderPageTest } from './ReaderPage.test.utils';

vi.mock('../services/feeds');
vi.mock('../services/feedItems', async () => (await import('../services/feedItems.test.utils')).mockItemSync());
vi.mock('../services/feedItemsCache', () => ({
  readFeedItemsCache: vi.fn(),
  writeFeedItemsCache: vi.fn(async () => true),
  removeCachedFeedItem: vi.fn(async () => true),
  applyCachedFeedChanges: vi.fn(async () => true),
  updateCachedFeedCursor: vi.fn(async () => true),
  deleteFeedItemsCache: vi.fn(async () => true),
}));
vi.mock('../state/useAuth', () => {
  const auth = { user: { id: 1, name: 'reader' } };
  return { useAuth: () => auth };
});

const USER = { id: 1, name: 'reader' };
const NEW_URL = 'https://www.instagram.com/new_name';
const FEEDS = [
  { id: 2, title: 'old_name', type: 'inst', url: 'https://www.instagram.com/old_name' },
  { id: 3, title: 'My stories', type: 'stories', url: 'https://www.instagram.com/old_name' },
  { id: 4, title: 'Other', type: 'inst', url: 'https://www.instagram.com/other' },
];
const renamed = { link: `${NEW_URL}#feed-renamed`, title: 'Renamed', text: '' };
const ITEMS = [
  { id: 15, feedId: 3, ...renamed },
  { id: 14, feedId: 2, ...renamed },
  { id: 13, feedId: 4, ...renamed, link: 'https://www.instagram.com/other_new#feed-renamed', title: 'Another rename' },
  { id: 12, feedId: 2, link: 'https://example.com/post', title: 'Ordinary post', text: '' },
];

beforeEach(() => {
  stubLocalStorage();
  vi.mocked(getAllFeeds).mockResolvedValue(FEEDS);
  vi.mocked(syncFeedItems).mockResolvedValue(snapshot(ITEMS));
  vi.mocked(deleteFeedItemById).mockResolvedValue();
});
afterEach(resetReaderPageTest);

it.each(['review', 'scroll'])('updates the subscriptions and removes answered messages in %s mode', async (view) => {
  vi.mocked(updateFeedUrl).mockResolvedValue([
    { ...FEEDS[0], title: 'new_name', url: NEW_URL }, { ...FEEDS[1], url: NEW_URL },
  ]);
  renderReader(`/reader?view=${view}`);
  fireEvent.click((await screen.findAllByRole('button', { name: 'Change name to new_name' }))[0]);

  await waitFor(() => expect(screen.queryByRole('heading', { name: 'Renamed' })).toBeNull());
  expect(updateFeedUrl).toHaveBeenCalledExactlyOnceWith(3, NEW_URL, USER);
  await waitFor(() => expect(removeCachedFeedItem).toHaveBeenCalledTimes(2));
  expect(vi.mocked(deleteFeedItemById).mock.calls.map(([id]) => id).sort()).toEqual([14, 15]);
  expect(getAllFeeds).toHaveBeenCalledOnce();
  if (view === 'review') {
    // Decide on the remaining cards until the updated feed's post is current.
    if (!screen.queryByText('Ordinary post')) fireEvent.click(screen.getByRole('button', { name: 'Keep' }));
    await screen.findByText('Ordinary post');
    expect(screen.getByRole('link', { name: /new_name/ })).toBeTruthy();
  } else {
    expect(screen.getByRole('heading', { name: 'Another rename' })).toBeTruthy();
  }
});

it('keeps the message when the new subscription already exists', async () => {
  vi.mocked(updateFeedUrl).mockRejectedValue(new ApiError('Conflict', 409));
  renderReader();
  fireEvent.click(await screen.findByRole('button', { name: 'Change name to new_name' }));
  expect((await screen.findByRole('alert')).textContent).toContain('already have a subscription to new_name');
  expect(screen.getByRole('heading', { name: 'Renamed' })).toBeTruthy();
  expect(deleteFeedItemById).not.toHaveBeenCalled();
});
