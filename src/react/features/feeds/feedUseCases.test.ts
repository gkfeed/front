import { describe, expect, it, vi } from 'vitest';

import type { OpenGraphPreview } from '../../../../shared/previewContracts';
import type { Feed, FeedItem } from '../../types';
import type {
  FeedCommandPort,
  FeedItemsPort,
  FeedItemsCachePort,
  FeedMetadataPort,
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

  it('normalizes URL-only feed creation', async () => {
    const ports = createPorts();
    const { commandPort, metadataPort } = ports;
    const useCases = createFeedUseCases(ports);

    await useCases.saveFeed({
      title: '',
      type: 'web',
      url: '  https://example.com/feed.xml  ',
    }, 'lazy', user);

    expect(commandPort.createFeedFromUrl).toHaveBeenCalledWith(
      { url: 'https://example.com/feed.xml' },
      user,
    );
    expect(commandPort.createFeed).not.toHaveBeenCalled();
    expect(metadataPort.getOpenGraphPreview).not.toHaveBeenCalled();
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

  it('resolves canonical YouTube channel metadata before creation', async () => {
    const preview = createOpenGraphPreview('  Fresh Technologies  ');
    const ports = createPorts(preview);
    const { commandPort, metadataPort } = ports;
    const useCases = createFeedUseCases(ports);

    await useCases.saveFeed({
      title: '',
      type: 'web',
      url: 'https://youtube.com/channel/UCSiRS-W-yfPOg3VK1tthlXQ?si=shared',
    }, 'lazy', user);

    const canonicalUrl = 'https://www.youtube.com/channel/UCSiRS-W-yfPOg3VK1tthlXQ';
    expect(metadataPort.getOpenGraphPreview).toHaveBeenCalledWith(canonicalUrl);
    expect(commandPort.createFeed).toHaveBeenCalledWith({
      title: 'Fresh Technologies',
      type: 'yt',
      url: canonicalUrl,
    }, user);
    expect(commandPort.createFeedFromUrl).not.toHaveBeenCalled();
  });

  it('creates the Liveball homepage directly without relying on lazy API detection or page metadata', async () => {
    const ports = createPorts();
    await createFeedUseCases(ports).saveFeed({
      title: '', type: 'web', url: 'https://www.liveball.sx/?ref=share',
    }, 'lazy', user);

    expect(ports.commandPort.createFeed).toHaveBeenCalledWith({
      title: 'Liveball', type: 'liveball', url: 'https://liveball.sx/',
    }, user);
    expect(ports.commandPort.createFeedFromUrl).not.toHaveBeenCalled();
    expect(ports.metadataPort.getOpenGraphPreview).not.toHaveBeenCalled();
  });

  it('creates SoundCloud from a tracks URL even if profile metadata is unavailable', async () => {
    const ports = createPorts();
    vi.mocked(ports.metadataPort.getOpenGraphPreview).mockRejectedValue(new Error('unavailable'));
    const url = 'https://soundcloud.com/vgetnyl/tracks';
    await createFeedUseCases(ports).saveFeed({ title: '', type: 'web', url }, 'lazy', user);

    expect(ports.commandPort.createFeed).toHaveBeenCalledWith({ title: 'vgetnyl', type: 'soundcloud', url }, user);
    expect(ports.commandPort.createFeedFromUrl).not.toHaveBeenCalled();
  });

  it('creates a Boosty author subscription from a URL without remote detection or metadata', async () => {
    const ports = createPorts();
    const feeds = createFeedUseCases(ports);
    const url = 'http://www.boosty.to/A-b_c.d/?ref=share';
    expect(await feeds.suggestFeedType(url, '')).toEqual({ type: 'boosty', confidence: 1 });
    expect(await feeds.suggestFeedTitle(url)).toBe('A-b_c.d');
    await feeds.saveFeed({ title: '', type: 'web', url }, 'lazy', user);

    expect(ports.commandPort.createFeed).toHaveBeenCalledWith({ title: 'A-b_c.d', type: 'boosty', url }, user);
    expect(ports.commandPort.createFeedFromUrl).not.toHaveBeenCalled();
    expect(ports.metadataPort.getFeedTypeSuggestion).not.toHaveBeenCalled();
    expect(ports.metadataPort.getOpenGraphPreview).not.toHaveBeenCalled();
  });

  it.each(['lazy', 'extended'] as const)('resolves handle URLs before %s creation and preserves tabs', async (mode) => {
    for (const tab of ['', '/videos', '/shorts', '/streams']) {
      const ports = createPorts(createOpenGraphPreview('Channel title'));
      const url = `https://www.youtube.com/channel/UC5TRrMsWLy7flttFTyS-bOA${tab}`;
      vi.mocked(ports.metadataPort.resolveYoutubeChannel).mockResolvedValue({
        channelId: 'UC5TRrMsWLy7flttFTyS-bOA', url,
      });
      await createFeedUseCases(ports).saveFeed({
        title: 'Manual title', type: 'yt', url: ` https://www.youtube.com/@sendependa_dio_games${tab}?si=share `,
      }, mode, user);
      expect(ports.commandPort.createFeed).toHaveBeenCalledWith({
        title: mode === 'lazy' ? 'Channel title' : 'Manual title', type: 'yt', url,
      }, user);
      expect(ports.commandPort.createFeedFromUrl).not.toHaveBeenCalled();
    }
  });

  it.each(['lazy', 'extended'] as const)('does not create anything when %s channel resolution fails', async (mode) => {
    const ports = createPorts();
    vi.mocked(ports.metadataPort.resolveYoutubeChannel).mockRejectedValue(new Error('unresolved'));
    await expect(createFeedUseCases(ports).saveFeed({
      title: 'Channel', type: 'yt', url: 'https://www.youtube.com/@sendependa_dio/videos',
    }, mode, user)).rejects.toThrow('unresolved');
    expect(ports.commandPort.createFeed).not.toHaveBeenCalled();
    expect(ports.commandPort.createFeedFromUrl).not.toHaveBeenCalled();
  });

  it('normalizes permanent manual URLs without resolving them again', async () => {
    const ports = createPorts();
    const url = 'https://www.youtube.com/channel/UC5TRrMsWLy7flttFTyS-bOA/streams';
    const useCases = createFeedUseCases(ports);
    await useCases.saveFeed({ title: 'Streams', type: 'yt', url: `${url}/?si=share#top` }, 'extended', user);
    await useCases.saveFeed({ title: 'Streams', type: 'yt', url }, 'extended', user);
    expect(ports.commandPort.createFeed).toHaveBeenNthCalledWith(1, { title: 'Streams', type: 'yt', url }, user);
    expect(ports.commandPort.createFeed).toHaveBeenNthCalledWith(2, { title: 'Streams', type: 'yt', url }, user);
    expect(ports.metadataPort.resolveYoutubeChannel).not.toHaveBeenCalled();
    expect(ports.metadataPort.getOpenGraphPreview).not.toHaveBeenCalled();
  });

  it.each(['https://www.youtube.com/watch?v=video', 'https://www.youtube.com/playlist?list=PLtest'])('does not resolve non-channel YouTube input %s', async (url) => {
    const ports = createPorts();
    await createFeedUseCases(ports).saveFeed({ title: 'Video or playlist', type: 'yt', url }, 'extended', user);
    expect(ports.metadataPort.resolveYoutubeChannel).not.toHaveBeenCalled();
    expect(ports.commandPort.createFeed).toHaveBeenCalledWith({ title: 'Video or playlist', type: 'yt', url }, user);
  });

  it('trims manual feed input without loading metadata', async () => {
    const ports = createPorts();
    const { commandPort, metadataPort } = ports;
    const useCases = createFeedUseCases(ports);

    await useCases.saveFeed({
      title: '  News  ',
      type: '  web  ',
      url: '  https://example.com/feed.xml  ',
    }, 'extended', null);

    expect(commandPort.createFeed).toHaveBeenCalledWith({
      title: 'News',
      type: 'web',
      url: 'https://example.com/feed.xml',
    }, null);
    expect(metadataPort.getOpenGraphPreview).not.toHaveBeenCalled();
  });

  it('creates posts and stories feeds from one Instagram profile', async () => {
    const ports = createPorts();
    const { commandPort } = ports;
    const useCases = createFeedUseCases(ports);

    await useCases.saveFeed({
      title: '  katya.marfaknchov  ',
      type: '  inst  ',
      url: '  https://www.instagram.com/katya.marfaknchov?stkn=share  ',
    }, 'extended', user);

    const profileUrl = 'https://www.instagram.com/katya.marfaknchov';
    expect(commandPort.createFeed).toHaveBeenCalledTimes(2);
    expect(commandPort.createFeed).toHaveBeenNthCalledWith(1, {
      title: 'katya.marfaknchov',
      type: 'inst',
      url: profileUrl,
    }, user);
    expect(commandPort.createFeed).toHaveBeenNthCalledWith(2, {
      title: 'katya.marfaknchov',
      type: 'stories',
      url: profileUrl,
    }, user);
  });

  it('resumes Instagram profile creation after the stories request fails', async () => {
    const ports = createPorts();
    const created: Feed[] = [];
    vi.mocked(ports.queryPort.getAllFeeds).mockImplementation(async () => [...created]);
    let failStories = true;
    vi.mocked(ports.commandPort.createFeed).mockImplementation(async (feed) => {
      if (feed.type === 'stories' && failStories) {
        failStories = false;
        throw new Error('Connection lost');
      }
      created.push({ ...feed, id: created.length + 1, url: `${feed.url}/` });
    });
    const useCases = createFeedUseCases(ports);
    const input = { title: 'Example', type: 'inst', url: 'https://www.instagram.com/example/' };

    await expect(useCases.saveFeed(input, 'extended', user)).rejects.toThrow('Connection lost');
    await expect(useCases.saveFeed(input, 'extended', user)).resolves.toBeUndefined();

    expect(created.map(({ type }) => type)).toEqual(['inst', 'stories']);
    expect(vi.mocked(ports.commandPort.createFeed).mock.calls.map(([feed]) => feed.type))
      .toEqual(['inst', 'stories', 'stories']);
  });

  it('falls back to a readable URL segment when title metadata is unavailable', async () => {
    const ports = createPorts();
    vi.mocked(ports.metadataPort.getOpenGraphPreview).mockRejectedValue(new Error('blocked'));
    const useCases = createFeedUseCases(ports);

    await expect(useCases.suggestFeedTitle(
      'https://de.pornhub.com/model/aquari',
    )).resolves.toBe('Aquari');
  });

  it('uses the Instagram username instead of its generic page metadata', async () => {
    const ports = createPorts(createOpenGraphPreview('Instagram'));
    const useCases = createFeedUseCases(ports);

    await expect(useCases.suggestFeedTitle(
      'https://www.instagram.com/katya.marfaknchov?stkn=ZmJ1bHY0bWZ6eXh2',
    )).resolves.toBe('katya.marfaknchov');
    expect(ports.metadataPort.getOpenGraphPreview).not.toHaveBeenCalled();
  });
});

function createPorts(preview = createOpenGraphPreview('Feed')): {
  queryPort: FeedQueryPort;
  itemsPort: FeedItemsPort;
  commandPort: FeedCommandPort;
  metadataPort: FeedMetadataPort;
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
      createFeed: vi.fn().mockResolvedValue(undefined),
      createFeedFromUrl: vi.fn().mockResolvedValue(undefined),
    },
    metadataPort: {
      resolveYoutubeChannel: vi.fn(),
      getOpenGraphPreview: vi.fn().mockResolvedValue(preview),
      getFeedTypeSuggestion: vi.fn().mockResolvedValue({ type: 'web', confidence: 1 }),
    },
    cachePort: {
      read: vi.fn().mockResolvedValue(undefined),
      write: vi.fn().mockResolvedValue(undefined),
      delete: vi.fn().mockResolvedValue(undefined),
    },
  };
}

function createOpenGraphPreview(title: string): OpenGraphPreview {
  return {
    url: 'https://example.com',
    title,
    description: null,
    image: null,
    video: null,
    siteName: null,
    type: null,
    providerData: null,
  };
}
