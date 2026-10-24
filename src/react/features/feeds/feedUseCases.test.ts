import { describe, expect, it, vi } from 'vitest';

import type { FeedItem } from '../../types';
import type {
  FeedCommandPort,
  FeedItemsPort,
  FeedItemsCachePort,
  FeedQueryPort,
} from '../featurePorts';
import { createFeedUseCases } from './feedUseCases';
import { ApiError } from '../../services/apiClient';

const user = { id: 1, name: 'reader' };
const cachedItem: FeedItem = {
  id: 1,
  feedId: 1,
  link: 'https://example.com/cached',
  title: 'Cached',
  text: '',
};
const currentItem: FeedItem = {
  ...cachedItem,
  id: 2,
  link: 'https://example.com/current',
  title: 'Current',
};

describe('feed use cases', () => {
  it('shows cached items and applies changes without downloading the full list', async () => {
    const ports = createPorts();
    const { itemsPort, cachePort } = ports;
    vi.mocked(cachePort.read).mockResolvedValue({ items: [cachedItem], cursor: 'saved' });
    vi.mocked(itemsPort.getFeedItemChanges).mockResolvedValue({
      upserted: [currentItem], deletedIds: [cachedItem.id], nextCursor: 'next', hasMore: false,
    });
    const onCached = vi.fn();
    const useCases = createFeedUseCases(ports);

    await expect(useCases.loadFeedItems(user, { onCached })).resolves.toEqual([currentItem]);
    expect(onCached).toHaveBeenCalledWith([cachedItem]);
    expect(itemsPort.syncFeedItems).not.toHaveBeenCalled();
    expect(itemsPort.getFeedItemChanges).toHaveBeenCalledWith(user, 'saved', undefined);
    expect(cachePort.write).toHaveBeenCalledWith('reader', { items: [currentItem], cursor: 'next' });
  });

  it('upgrades a legacy cache record through a full sync', async () => {
    const ports = createPorts();
    vi.mocked(ports.cachePort.read).mockResolvedValue({ items: [cachedItem] });
    vi.mocked(ports.itemsPort.syncFeedItems).mockResolvedValue({ items: [currentItem], cursor: 'sync' });
    const onCached = vi.fn();
    const onProgress = vi.fn();
    const useCases = createFeedUseCases(ports);

    await expect(useCases.loadFeedItems(user, { onCached, onProgress }))
      .resolves.toEqual([currentItem]);
    expect(onCached).toHaveBeenCalledWith([cachedItem]);
    expect(ports.itemsPort.syncFeedItems).toHaveBeenCalledWith(user, undefined, onProgress, 10);
    expect(ports.itemsPort.getFeedItemChanges).toHaveBeenCalledWith(user, 'sync', undefined);
  });

  it('publishes each committed change snapshot before a later page fails', async () => {
    const ports = createPorts();
    vi.mocked(ports.cachePort.read).mockResolvedValue({ items: [cachedItem], cursor: 'saved' });
    vi.mocked(ports.itemsPort.getFeedItemChanges)
      .mockResolvedValueOnce({ upserted: [currentItem], deletedIds: [cachedItem.id], nextCursor: 'page2', hasMore: true })
      .mockRejectedValueOnce(new Error('Later page failed'));
    const onProgress = vi.fn();

    await expect(createFeedUseCases(ports).loadFeedItems(user, { onProgress }))
      .rejects.toThrow('Later page failed');

    expect(ports.cachePort.write).toHaveBeenCalledWith('reader', { items: [currentItem], cursor: 'page2' });
    expect(onProgress).toHaveBeenCalledExactlyOnceWith([currentItem], true);
  });

  it('replays changes after the initial pages using their first sync cursor', async () => {
    const ports = createPorts();
    vi.mocked(ports.itemsPort.syncFeedItems).mockResolvedValue({ items: [cachedItem], cursor: 'first-page' });
    vi.mocked(ports.itemsPort.getFeedItemChanges).mockResolvedValue({
      upserted: [currentItem], deletedIds: [cachedItem.id], nextCursor: 'latest', hasMore: false,
    });

    await expect(createFeedUseCases(ports).loadFeedItems(user)).resolves.toEqual([currentItem]);
    expect(ports.itemsPort.getFeedItemChanges).toHaveBeenCalledWith(user, 'first-page', undefined);
    expect(ports.cachePort.write).toHaveBeenNthCalledWith(1, 'reader', {
      items: [cachedItem], cursor: 'first-page',
    });
    expect(ports.cachePort.write).toHaveBeenNthCalledWith(2, 'reader', {
      items: [currentItem], cursor: 'latest',
    });
  });

  it('recovers from an invalid saved cursor with a full sync', async () => {
    const ports = createPorts();
    vi.mocked(ports.cachePort.read).mockResolvedValue({ items: [cachedItem], cursor: 'expired' });
    vi.mocked(ports.itemsPort.getFeedItemChanges)
      .mockRejectedValueOnce(new ApiError('Invalid cursor', 400))
      .mockResolvedValue({ upserted: [], deletedIds: [], nextCursor: 'next', hasMore: false });
    vi.mocked(ports.itemsPort.syncFeedItems).mockResolvedValue({ items: [currentItem], cursor: 'fresh' });

    await expect(createFeedUseCases(ports).loadFeedItems(user)).resolves.toEqual([currentItem]);
    expect(ports.itemsPort.syncFeedItems).toHaveBeenCalledOnce();
    expect(ports.cachePort.write).toHaveBeenCalledWith('reader', {
      items: [currentItem], cursor: 'next',
    });
  });

  it('restarts a full sync if its cursor expires before changes are read', async () => {
    const ports = createPorts();
    vi.mocked(ports.itemsPort.syncFeedItems)
      .mockResolvedValueOnce({ items: [cachedItem], cursor: 'expired' })
      .mockResolvedValueOnce({ items: [currentItem], cursor: 'fresh' });
    vi.mocked(ports.itemsPort.getFeedItemChanges)
      .mockRejectedValueOnce(new ApiError('Invalid cursor', 400))
      .mockResolvedValueOnce({ upserted: [], deletedIds: [], nextCursor: 'latest', hasMore: false });

    await expect(createFeedUseCases(ports).loadFeedItems(user)).resolves.toEqual([currentItem]);
    expect(ports.itemsPort.syncFeedItems).toHaveBeenCalledTimes(2);
  });

  it('persists each change page before requesting the next one', async () => {
    const ports = createPorts();
    vi.mocked(ports.cachePort.read).mockResolvedValue({ items: [cachedItem], cursor: 'saved' });
    let finishWrite!: () => void;
    vi.mocked(ports.cachePort.write).mockImplementationOnce(() => new Promise<void>((resolve) => {
      finishWrite = resolve;
    }));
    vi.mocked(ports.itemsPort.getFeedItemChanges)
      .mockResolvedValueOnce({ upserted: [currentItem], deletedIds: [], nextCursor: 'page2', hasMore: true })
      .mockResolvedValueOnce({ upserted: [], deletedIds: [cachedItem.id], nextCursor: 'final', hasMore: false });
    const load = createFeedUseCases(ports).loadFeedItems(user);
    await vi.waitFor(() => expect(ports.cachePort.write).toHaveBeenCalledOnce());
    expect(ports.itemsPort.getFeedItemChanges).toHaveBeenCalledOnce();
    finishWrite();
    await expect(load).resolves.toEqual([currentItem]);
    expect(ports.itemsPort.getFeedItemChanges).toHaveBeenCalledTimes(2);
    expect(ports.cachePort.write).toHaveBeenLastCalledWith('reader', {
      items: [currentItem], cursor: 'final',
    });
  });

  it('removes a locally deleted item without discarding the change cursor', async () => {
    const ports = createPorts();
    vi.mocked(ports.cachePort.read).mockResolvedValue({
      items: [currentItem, cachedItem], cursor: 'saved',
    });
    const useCases = createFeedUseCases(ports);
    await useCases.loadFeedItems(user);

    useCases.removeFeedItemFromCache(user, currentItem.id);
    await vi.waitFor(() => expect(ports.cachePort.write).toHaveBeenLastCalledWith('reader', {
      items: [cachedItem], cursor: 'next',
    }));
    await expect(useCases.loadFeedItems(user)).resolves.toEqual([cachedItem]);
    expect(ports.itemsPort.syncFeedItems).not.toHaveBeenCalled();
    expect(ports.cachePort.delete).not.toHaveBeenCalled();
  });

  it('persists local deletions without rewriting the full cached snapshot', async () => {
    const ports = createPorts();
    const removeItem = vi.fn().mockResolvedValue(undefined);
    ports.cachePort.removeItem = removeItem;
    vi.mocked(ports.cachePort.read).mockResolvedValue({ items: [currentItem, cachedItem], cursor: 'saved' });
    const useCases = createFeedUseCases(ports);
    await useCases.loadFeedItems(user);
    vi.mocked(ports.cachePort.write).mockClear();
    useCases.removeFeedItemFromCache(user, currentItem.id);
    await vi.waitFor(() => expect(removeItem).toHaveBeenCalledWith('reader', currentItem.id));
    expect(ports.cachePort.write).not.toHaveBeenCalled();
    await expect(useCases.loadFeedItems(user)).resolves.toEqual([cachedItem]);
  });

  it('does not rewrite an unchanged snapshot on refresh', async () => {
    const ports = createPorts();
    vi.mocked(ports.cachePort.read).mockResolvedValue({ items: [cachedItem], cursor: 'saved' });
    vi.mocked(ports.itemsPort.getFeedItemChanges).mockResolvedValue({ upserted: [], deletedIds: [], nextCursor: 'saved', hasMore: false });
    const useCases = createFeedUseCases(ports);
    await expect(useCases.loadFeedItems(user)).resolves.toEqual([cachedItem]);
    await expect(useCases.loadFeedItems(user)).resolves.toEqual([cachedItem]);
    expect(ports.cachePort.write).not.toHaveBeenCalled();
    expect(ports.cachePort.read).toHaveBeenCalledOnce();
  });

  it('advances a cursor without rewriting an unchanged snapshot', async () => {
    const ports = createPorts();
    const updateCursor = vi.fn().mockResolvedValue(undefined);
    ports.cachePort.updateCursor = updateCursor;
    vi.mocked(ports.cachePort.read).mockResolvedValue({ items: [cachedItem], cursor: 'saved' });
    vi.mocked(ports.itemsPort.getFeedItemChanges).mockResolvedValue({ upserted: [], deletedIds: [], nextCursor: 'next', hasMore: false });
    const useCases = createFeedUseCases(ports);
    await expect(useCases.loadFeedItems(user)).resolves.toEqual([cachedItem]);
    expect(updateCursor).toHaveBeenCalledWith('reader', 'next');
    expect(ports.cachePort.write).not.toHaveBeenCalled();
    await useCases.loadFeedItems(user);
    expect(ports.itemsPort.getFeedItemChanges).toHaveBeenLastCalledWith(user, 'next', undefined);
  });

  it('persists remote deletions and their cursor without rewriting the snapshot', async () => {
    const ports = createPorts();
    const applyChanges = vi.fn().mockResolvedValue(undefined);
    ports.cachePort.applyChanges = applyChanges;
    vi.mocked(ports.cachePort.read).mockResolvedValue({ items: [currentItem, cachedItem], cursor: 'saved' });
    vi.mocked(ports.itemsPort.getFeedItemChanges).mockResolvedValue({
      upserted: [], deletedIds: [currentItem.id], nextCursor: 'next', hasMore: false,
    });
    const useCases = createFeedUseCases(ports);
    await expect(useCases.loadFeedItems(user)).resolves.toEqual([cachedItem]);
    expect(applyChanges).toHaveBeenCalledWith('reader', [], [currentItem.id], 'next');
    expect(ports.cachePort.write).not.toHaveBeenCalled();
  });

  it('persists new and changed items without rewriting the full snapshot', async () => {
    const ports = createPorts();
    const applyChanges = vi.fn().mockResolvedValue(undefined);
    ports.cachePort.applyChanges = applyChanges;
    vi.mocked(ports.cachePort.read).mockResolvedValue({ items: [cachedItem], cursor: 'saved' });
    vi.mocked(ports.itemsPort.getFeedItemChanges).mockResolvedValue({
      upserted: [currentItem], deletedIds: [], nextCursor: 'next', hasMore: false,
    });
    const useCases = createFeedUseCases(ports);
    await useCases.loadFeedItems(user);
    expect(applyChanges).toHaveBeenCalledWith('reader', [currentItem], [], 'next');
    expect(ports.cachePort.write).not.toHaveBeenCalled();
  });

  it('does not restore an in-flight snapshot after cache invalidation', async () => {
    const ports = createPorts();
    let finishLoad!: (snapshot: { items: FeedItem[]; cursor: string }) => void;
    vi.mocked(ports.itemsPort.syncFeedItems).mockImplementation(() => new Promise((resolve) => {
      finishLoad = resolve;
    }));
    const useCases = createFeedUseCases(ports);
    const load = useCases.loadFeedItems(user);
    await vi.waitFor(() => expect(ports.itemsPort.syncFeedItems).toHaveBeenCalledOnce());
    useCases.invalidateFeedItemsCache(user);
    finishLoad({ items: [currentItem], cursor: 'sync' });
    await load;
    expect(ports.cachePort.delete).toHaveBeenCalledWith('reader');
    expect(ports.cachePort.write).not.toHaveBeenCalled();
  });

  it('does not cache a cancelled sync and downloads all pages on the next load', async () => {
    const ports = createPorts();
    const controller = new AbortController();
    vi.mocked(ports.itemsPort.syncFeedItems)
      .mockImplementationOnce(async () => {
        controller.abort();
        return { items: [currentItem], cursor: 'partial' };
      })
      .mockResolvedValueOnce({ items: [currentItem, cachedItem], cursor: 'complete' });
    const useCases = createFeedUseCases(ports);

    await expect(useCases.loadFeedItems(user, { signal: controller.signal }))
      .rejects.toMatchObject({ name: 'AbortError' });
    expect(ports.cachePort.write).not.toHaveBeenCalled();
    expect(ports.itemsPort.getFeedItemChanges).not.toHaveBeenCalled();

    await expect(useCases.loadFeedItems(user)).resolves.toEqual([currentItem, cachedItem]);
    expect(ports.itemsPort.syncFeedItems).toHaveBeenCalledTimes(2);
    expect(ports.itemsPort.getFeedItemChanges).toHaveBeenCalledWith(user, 'complete', undefined);
  });

  it.each([
    'https://example.com/feed.xml',
    'https://youtube.com/channel/UCSiRS-W-yfPOg3VK1tthlXQ/shorts?si=shared',
    'https://youtube.com/@gkfeed/streams',
    'https://www.instagram.com/Example/',
  ])('delegates creation without explicit metadata to one command without reading feeds: %s', async (url) => {
    const ports = createPorts();
    await createFeedUseCases(ports).saveFeed({ title: '', type: '', url: `  ${url}  ` }, user);

    expect(ports.commandPort.createFeed).toHaveBeenCalledExactlyOnceWith({ url }, user);
    expect(ports.queryPort.getAllFeeds).not.toHaveBeenCalled();
  });

  it.each([
    ['inst', { type: 'inst' }],
    ['stories', { type: 'stories' }],
    ['inst+stories', { types: ['inst', 'stories'] }],
  ])('creates the explicit Instagram selection in one command: %s', async (type, selection) => {
    const ports = createPorts();
    const url = 'https://instagram.com/Example/';
    await createFeedUseCases(ports).saveFeed({ title: ' My name ', type, url }, user);

    expect(ports.commandPort.createFeed).toHaveBeenCalledExactlyOnceWith({ url, title: 'My name', ...selection }, user);
    expect(ports.queryPort.getAllFeeds).not.toHaveBeenCalled();
  });

  it('preserves an explicitly chosen Web type and a manual title', async () => {
    const ports = createPorts();
    const { commandPort } = ports;
    const useCases = createFeedUseCases(ports);

    await useCases.saveFeed({
      title: '  News  ',
      type: '  web  ',
      url: '  https://example.com/feed.xml  ',
    }, null);

    expect(commandPort.createFeed).toHaveBeenCalledWith({
      title: 'News',
      type: 'web',
      url: 'https://example.com/feed.xml',
    }, null);
  });

  it.each([
    { title: '', type: 'soundcloud', url: 'https://soundcloud.com/example/tracks', expectedTitle: 'example' },
    { title: '', type: 'steam:wishlist', url: 'https://store.steampowered.com/wishlist/profiles/76561198000000000/', expectedTitle: 'Steam Wishlist' },
    { title: 'Free games', type: 'epic:freegames', url: 'https://store.epicgames.com/en-US/free-games', expectedTitle: 'Free games' },
    { title: '', type: 'liveball', url: 'https://liveball.sx/', expectedTitle: 'Liveball' },
  ])('keeps the existing endpoint for $type until the v2 catalog supports it', async ({ title, type, url, expectedTitle }) => {
    const ports = createPorts();
    await createFeedUseCases(ports).saveFeed({ title, type, url }, user);

    expect(ports.commandPort.createLegacyFeed).toHaveBeenCalledExactlyOnceWith({ title: expectedTitle, type, url }, user);
    expect(ports.commandPort.createFeed).not.toHaveBeenCalled();
  });
});

function createPorts(): {
  queryPort: FeedQueryPort;
  itemsPort: FeedItemsPort;
  commandPort: FeedCommandPort;
  cachePort: FeedItemsCachePort;
} {
  return {
    queryPort: {
      getAllFeeds: vi.fn().mockResolvedValue([]),
      getFeedById: vi.fn().mockResolvedValue(undefined),
    },
    itemsPort: {
      syncFeedItems: vi.fn().mockResolvedValue({ items: [], cursor: 'sync' }),
      getFeedItemChanges: vi.fn().mockResolvedValue({
        upserted: [], deletedIds: [], nextCursor: 'next', hasMore: false,
      }),
    },
    commandPort: {
      deleteFeedItemById: vi.fn().mockResolvedValue(undefined),
      deleteFeedById: vi.fn().mockResolvedValue(undefined),
      createFeed: vi.fn().mockResolvedValue([]),
      createLegacyFeed: vi.fn().mockResolvedValue([]),
    },
    cachePort: {
      read: vi.fn().mockResolvedValue(undefined),
      write: vi.fn().mockResolvedValue(undefined),
      delete: vi.fn().mockResolvedValue(undefined),
    },
  };
}
