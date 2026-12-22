import { afterEach, describe, expect, it, vi } from 'vitest';

import { getFeedItemChanges, getFeedItems, syncFeedItems } from '../../services/feedItems';
import { createFeedItemsLoader } from './feedItemsLoader';

const user = { id: 1, name: 'reader' };
const item = (id: number) => ({ id, feedId: 1, title: 'Title', text: '', link: 'https://example.com' });
const saved = { items: [item(1), item(2)], cursor: 'old' };
const expired = () => Response.json({ code: 'cursor_expired' }, { status: 410 });
const page = (id: number, cursor: string, next = '') => Response.json({
  items: [{ ...item(id), feed_id: 1 }], sync_cursor: cursor, next_cursor: next, has_more: !!next,
});
const changes = (cursor: string, deleted: number[] = [], more = false) => Response.json({
  upserted: [], deleted_ids: deleted, next_cursor: cursor, has_more: more,
});

function setup(...responses: Response[]) {
  const request = vi.fn(async () => {
    const response = responses.shift();
    if (!response) throw new Error('Unexpected request');
    return response;
  });
  vi.stubGlobal('fetch', request);
  const cache = {
    read: vi.fn().mockResolvedValue(saved),
    write: vi.fn().mockResolvedValue(true),
    delete: vi.fn().mockResolvedValue(true),
    applyChanges: vi.fn().mockResolvedValue(true),
    removeItem: vi.fn().mockResolvedValue(true),
  };
  const loader = createFeedItemsLoader({ syncFeedItems, getFeedItemChanges }, cache);
  return { request, cache, loader };
}

afterEach(() => vi.unstubAllGlobals());

describe('item cursor recovery', () => {
  it('replaces stale items once after all snapshot and catch-up pages', async () => {
    const { loader, cache } = setup(
      expired(), page(4, 'first', 'page+2'), page(3, 'later'),
      changes('more', [3], true), changes('last'), changes('last'),
    );
    const onProgress = vi.fn();
    await expect(loader.load(user, { onProgress })).resolves.toEqual([item(4)]);
    expect(onProgress.mock.calls).toEqual([[[item(4)], true]]);
    expect(cache.write).toHaveBeenCalledExactlyOnceWith('reader', { items: [item(4)], cursor: 'last' });
    expect(cache.applyChanges).not.toHaveBeenCalled();
    await expect(loader.load(user)).resolves.toEqual([item(4)]);
    expect(vi.mocked(fetch).mock.calls.map(([url]) => url)).toEqual([
      '/api/v2/items/changes?cursor=old&limit=100',
      '/api/v2/items/sync?limit=10',
      '/api/v2/items/sync?limit=100&cursor=page%2B2',
      '/api/v2/items/changes?cursor=first&limit=100',
      '/api/v2/items/changes?cursor=more&limit=100',
      '/api/v2/items/changes?cursor=last&limit=100',
    ]);
  });

  it('discards the partial buffer when a continuation expires', async () => {
    const { loader, cache } = setup(page(2, 'old', 'next'), expired(), page(3, 'fresh'), changes('fresh'));
    cache.read.mockResolvedValue(undefined);
    await expect(loader.load(user)).resolves.toEqual([item(3)]);
    expect(fetch).toHaveBeenNthCalledWith(3, '/api/v2/items/sync?limit=10', expect.anything());
    expect(cache.write).toHaveBeenCalledExactlyOnceWith('reader', { items: [item(3)], cursor: 'fresh' });
  });

  it.each([
    [page(4, 'first', 'next'), expired()],
    [page(4, 'first'), expired()],
    [page(4, 'first'), changes('more', [4], true), new Response(null, { status: 503 })],
    [page(4, 'first'), changes('first', [], true)],
  ])('keeps the previous baseline on recovery failure %#', async (...responses) => {
    const { loader, cache, request } = setup(expired(), ...responses, changes('old'));
    const onProgress = vi.fn();
    await expect(loader.load(user, { onProgress })).rejects.toThrow();
    expect(request).toHaveBeenCalledTimes(responses.length + 1);
    expect(onProgress).not.toHaveBeenCalled();
    expect(cache.write).not.toHaveBeenCalled();
    expect(cache.delete).not.toHaveBeenCalled();
    expect(cache.applyChanges).not.toHaveBeenCalled();
    await expect(loader.load(user)).resolves.toEqual(saved.items);
    expect(fetch).toHaveBeenLastCalledWith('/api/v2/items/changes?cursor=old&limit=100', expect.anything());
  });

  it('aborts during catch-up without publishing or writing the replacement', async () => {
    const controller = new AbortController();
    const { loader, cache, request } = setup();
    request.mockResolvedValueOnce(expired()).mockResolvedValueOnce(page(4, 'fresh'))
      .mockImplementationOnce(async () => {
        controller.abort();
        return changes('last');
      });
    const onProgress = vi.fn();
    await expect(loader.load(user, { signal: controller.signal, onProgress }))
      .rejects.toMatchObject({ name: 'AbortError' });
    expect(cache.write).not.toHaveBeenCalled();
    expect(onProgress).not.toHaveBeenCalled();
  });

  it('repairs a failed replacement write before persisting further deltas', async () => {
    const { loader, cache } = setup(expired(), page(4, 'fresh'), changes('fresh'), changes('last', [4]));
    cache.write.mockResolvedValueOnce(false);
    await expect(loader.load(user)).resolves.toEqual([item(4)]);
    await expect(loader.load(user)).resolves.toEqual([]);
    expect(cache.applyChanges).not.toHaveBeenCalled();
    expect(cache.write).toHaveBeenLastCalledWith('reader', { items: [], cursor: 'last' });
  });

  it('restarts a Live scan without mixing buffers or reusing its progress offset', async () => {
    setup(page(1, 'old', 'next'), expired(), page(4, 'fresh', 'second'), page(3, 'fresh'));
    const progress = vi.fn();
    await expect(getFeedItems(user, undefined, undefined, progress)).resolves.toEqual([item(4), item(3)]);
    expect(progress).toHaveBeenCalledOnce();
  });

  it('does not publish an empty feed when invalidated during recovery', async () => {
    const { loader, cache, request } = setup(changes('fresh'));
    request.mockResolvedValueOnce(expired()).mockImplementationOnce(async () => {
      loader.invalidate(user);
      return page(1, 'fresh');
    });
    const onProgress = vi.fn();
    await expect(loader.load(user, { onProgress })).rejects.toThrow('invalidated');
    expect(cache.write).not.toHaveBeenCalled();
    expect(onProgress).not.toHaveBeenCalled();
  });

  it('preserves a local deletion while the replacement is loading', async () => {
    const { loader, cache, request } = setup(changes('fresh'));
    request.mockResolvedValueOnce(expired()).mockImplementationOnce(async () => {
      loader.remove(user, 1);
      return page(1, 'fresh');
    });
    await expect(loader.load(user)).resolves.toEqual([item(2)]);
    expect(cache.removeItem).toHaveBeenCalledWith('reader', 1);
    expect(cache.write).not.toHaveBeenCalled();
  });

  it.each([Response.json({ code: 'gone' }, { status: 410 }), new Response('gone', { status: 410 })])(
    'does not restart on unrelated 410 responses %#', async (response) => {
      const { loader, request } = setup(response);
      await expect(loader.load(user)).rejects.toMatchObject({ status: 410 });
      expect(request).toHaveBeenCalledOnce();
    },
  );
});
