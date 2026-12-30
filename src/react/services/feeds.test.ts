import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  createFeed,
  deleteFeedById,
  deleteFeedItemById,
  getAllFeeds,
  getFeedById,
  getFeedItems,
  updateFeedUrl,
} from './feeds';
import { getFeedItemChanges, syncFeedItems } from './feedItems';
import type { Feed } from '../types';

const USER = { id: 1, name: 'üser' };
const BROWSER_REQUEST = { credentials: 'same-origin', redirect: 'error', signal: expect.any(AbortSignal) };
const FEEDS: Feed[] = [
  { id: 1, title: 'News', type: 'rss', url: 'https://example.com/feed.xml' },
  { id: 2, title: 'Videos', type: 'youtube', url: 'https://youtube.com/example' },
];

function respondWith(body: unknown, status = 200) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(body, { status })));
}

function respondWithoutBody(status = 201) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status })));
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('feed service', () => {
  it('lists feeds with a browser session', async () => {
    respondWith(FEEDS);

    await expect(getAllFeeds(USER)).resolves.toEqual(FEEDS);
    expect(fetch).toHaveBeenCalledWith('/api/v1/list', BROWSER_REQUEST);
  });

  it('rejects missing user before requesting protected endpoints', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(getAllFeeds(null)).rejects.toMatchObject({
      message: 'Login required',
      status: 401,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('finds a feed by id from the current list', async () => {
    respondWith(FEEDS);

    await expect(getFeedById(2, USER)).resolves.toEqual(FEEDS[1]);
  });

  it('rejects malformed API data', async () => {
    respondWith([{ ...FEEDS[0], id: 0 }]);

    await expect(getAllFeeds(USER)).rejects.toThrow('Invalid API response');
  });

  it.each([
    { title: 'My title', type: 'yt', url: 'https://youtube.com/@example/shorts?si=shared' },
    { url: 'https://instagram.com/example' },
    { title: 'Posts', type: 'inst', url: 'https://instagram.com/example' },
    { type: 'stories', url: 'https://instagram.com/example' },
    { types: ['inst', 'stories'], url: 'https://instagram.com/example' },
  ])('creates subscriptions in one v2 request with explicit values preserved: %j', async (input) => {
    const results = [{ created: true, item: { ...FEEDS[0], userid: 0 } }];
    respondWith({ results });

    await expect(createFeed(input, USER)).resolves.toEqual(results);
    expect(fetch).toHaveBeenCalledExactlyOnceWith('/api/v2/feeds', {
      ...BROWSER_REQUEST,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  });

  it('accepts mixed existing/new results and a retry returning only existing resources', async () => {
    const input = { url: 'https://instagram.com/example', types: ['inst', 'stories'] };
    const posts = { id: 1, title: 'Original posts name', type: 'inst', url: input.url, userid: 1 };
    const stories = { ...posts, id: 2, title: 'Stories', type: 'stories' };
    const first = [{ created: false, item: posts }, { created: true, item: stories }];
    const retry = first.map((result) => ({ ...result, created: false }));
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new TypeError('Network error'))
      .mockResolvedValueOnce(Response.json({ results: first }))
      .mockResolvedValueOnce(Response.json({ results: retry }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(createFeed(input, USER)).rejects.toThrow('Network error');
    await expect(createFeed(input, USER)).resolves.toEqual(first);
    await expect(createFeed(input, USER)).resolves.toEqual(retry);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls.every(([url]) => url.endsWith('/api/v2/feeds'))).toBe(true);
  });

  it.each([
    {}, { created: true, item: FEEDS[0] }, { results: [] }, { results: null },
    { results: [{ created: 'true', item: { ...FEEDS[0], userid: 1 } }] },
    { results: [{ created: false, item: { ...FEEDS[0], id: 0, userid: 1 } }] },
    { results: [{ created: false, item: { ...FEEDS[0], userid: -1 } }] },
    { results: [{ created: false, item: FEEDS[0] }] },
    { results: [{ created: true, item: { ...FEEDS[0], userid: 1 } }, null] },
  ])('rejects a malformed creation result: %j', async (body) => {
    respondWith(body);
    await expect(createFeed({ url: 'https://example.com' }, USER)).rejects.toThrow('Invalid API response');
  });

  it('rejects invalid JSON instead of reporting success', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('not JSON')));
    await expect(createFeed({ url: 'https://example.com' }, USER)).rejects.toThrow();
  });

  it.each([
    [400, 'invalid_creation'], [422, 'type_required'], [502, 'detection_failed'],
    [502, 'youtube_channel_unresolved'], [503, 'detection_unavailable'], [504, 'resolution_timeout'],
  ])('preserves structured creation errors: %s %s', async (status, code) => {
    respondWith({ error: { code, message: 'Creation failed' } }, status);
    await expect(createFeed({ url: 'https://example.com' }, USER)).rejects.toMatchObject({
      name: 'FeedCreationError', status, code, message: 'Creation failed',
    });
  });

  it.each([[401, { error: 'Unauthorized' }], [500, 'storage failed']])('handles legacy error responses: %s', async (status, body) => {
    respondWith(body, status);
    await expect(createFeed({ url: 'https://example.com' }, USER)).rejects.toMatchObject({
      status, message: `Request failed with ${status}`,
    });
  });

  it('rejects creation without credentials before sending a request', async () => {
    respondWith({});
    await expect(createFeed({ url: 'https://example.com' }, null)).rejects.toMatchObject({ status: 401 });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('allows the API resolution budget before applying the client timeout', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn((_input, init: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    })));
    const creation = createFeed({ url: 'https://example.com' }, USER);
    const assertion = expect(creation).rejects.toMatchObject({ name: 'ApiTimeoutError', timeoutMs: 20_000 });
    await vi.advanceTimersByTimeAsync(15_000);
    expect(vi.mocked(fetch).mock.calls[0]?.[1]?.signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(5_000);
    await assertion;
  });

  it('replaces a subscription URL and returns every changed subscription', async () => {
    respondWith(FEEDS);
    await expect(updateFeedUrl(2, 'https://www.instagram.com/new_name', USER)).resolves.toEqual(FEEDS);
    expect(fetch).toHaveBeenCalledExactlyOnceWith('/api/v2/feeds/2', {
      ...BROWSER_REQUEST,
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'https://www.instagram.com/new_name' }),
    });
  });

  it.each([404, 405, 409])('reports the status of a refused URL replacement: %s', async (status) => {
    respondWith({ error: 'refused' }, status);
    await expect(updateFeedUrl(2, 'https://www.instagram.com/new_name', USER)).rejects.toMatchObject({ status });
  });

  it('loads and normalizes items from the v2 sync endpoint', async () => {
    respondWith({
      items: [
        { id: 10, feed_id: 2, link: 'https://vk.ru/wall-1_2', title: '\uFFFD', text: 'Text 🎉' },
        { id: 11, feed_id: 2, link: '', title: 'Missing link', text: '' },
      ],
      next_cursor: '',
      has_more: false,
      sync_cursor: 'sync-1',
    });

    await expect(getFeedItems(USER)).resolves.toEqual([
      { id: 10, feedId: 2, link: 'https://vk.com/wall-1_2', title: '', text: 'Text 🎉' },
    ]);
    expect(fetch).toHaveBeenCalledWith('/api/v2/items/sync?limit=100', BROWSER_REQUEST);
  });

  it('keeps the date of feed errors only', async () => {
    const link = 'https://example.com/rss';
    const date = '2026-12-28T11:20:00Z';
    const fields = { feed_id: 2, title: 'Title', text: '' };
    respondWith({
      items: [
        { ...fields, id: 12, link: `${link}#feed-error`, date },
        { ...fields, id: 11, link: `${link}#feed-error`, date: 'invalid' },
        { ...fields, id: 10, link, date },
      ],
      next_cursor: '', has_more: false, sync_cursor: 'sync-1',
    });

    const items = await getFeedItems(USER);
    expect(items.map((item) => item.failedAt)).toEqual([date, undefined, undefined]);
  });

  it('loads relative and legacy Shikimori anime links using the current host', async () => {
    respondWith({
      items: [
        { id: 1057, feed_id: 2, link: '/animes/59135-class-no-daikirai', title: 'Вышел 6 эпизод', text: '' },
        { id: 1058, feed_id: 2, link: 'https://shikimori.one/animes/59135-class-no-daikirai', title: 'Вышел 7 эпизод', text: '' },
      ],
      next_cursor: '', has_more: false, sync_cursor: 'sync-shiki',
    });

    const items = await getFeedItems(USER);
    expect(items.map((item) => item.link)).toEqual([
      'https://shikimori.io/animes/59135-class-no-daikirai',
      'https://shikimori.io/animes/59135-class-no-daikirai',
    ]);
  });

  it('follows opaque page cursors and preserves the first sync cursor', async () => {
    const onProgress = vi.fn();
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(Response.json({
        items: [{ id: 10, feed_id: 2, link: 'https://example.com/10', title: 'Ten', text: '' }],
        next_cursor: 'page+1', has_more: true, sync_cursor: 'sync-1',
      }))
      .mockResolvedValueOnce(Response.json({
        items: [{ id: 9, feed_id: 2, link: 'https://example.com/9', title: 'Nine', text: '' }],
        next_cursor: '', has_more: false, sync_cursor: 'sync-2',
      })));

    await expect(syncFeedItems(USER, undefined, onProgress, 10)).resolves.toEqual({
      items: [
        { id: 10, feedId: 2, link: 'https://example.com/10', title: 'Ten', text: '' },
        { id: 9, feedId: 2, link: 'https://example.com/9', title: 'Nine', text: '' },
      ],
      cursor: 'sync-1',
    });
    expect(onProgress).toHaveBeenCalledTimes(2);
    expect(fetch).toHaveBeenNthCalledWith(2,
      '/api/v2/items/sync?limit=100&cursor=page%2B1',
      expect.any(Object));
  });

  it('loads beyond 1000 items without an implicit cap', async () => {
    let pageIndex = 0;
    vi.stubGlobal('fetch', vi.fn().mockImplementation(() => {
      const index = pageIndex++;
      return Promise.resolve(Response.json({
        items: Array.from({ length: 100 }, (_, offset) => {
          const id = 2_000 - index * 100 - offset;
          return { id, feed_id: 2, link: `https://example.com/${id}`, title: `${id}`, text: '' };
        }),
        next_cursor: index < 10 ? `page-${index + 1}` : '',
        has_more: index < 10,
        sync_cursor: 'first',
      }));
    }));

    await expect(getFeedItems(USER)).resolves.toHaveLength(1_100);
    expect(fetch).toHaveBeenCalledTimes(11);
  });

  it.each(['response', 'progress'] as const)('rejects cancellation during %s instead of returning a partial snapshot', async (stage) => {
    const controller = new AbortController();
    const page = {
      items: [{ id: 10, feed_id: 2, link: 'https://example.com/10', title: 'Ten', text: '' }],
      next_cursor: 'page-2', has_more: true, sync_cursor: 'baseline',
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => {
        if (stage === 'response') controller.abort();
        return page;
      },
    }));
    const onProgress = vi.fn(() => {
      if (stage === 'progress') controller.abort();
      return false;
    });

    await expect(syncFeedItems(USER, controller.signal, onProgress))
      .rejects.toMatchObject({ name: 'AbortError' });
    expect(fetch).toHaveBeenCalledOnce();
    expect(onProgress).toHaveBeenCalledTimes(stage === 'response' ? 0 : 1);
  });

  it('allows Live discovery to stop pagination without cancelling the request', async () => {
    respondWith({
      items: [{ id: 10, feed_id: 2, link: 'https://example.com/10', title: 'Ten', text: '' }],
      next_cursor: 'page-2', has_more: true, sync_cursor: 'baseline',
    });

    await expect(getFeedItems(USER, undefined, undefined, () => false))
      .resolves.toEqual([{ id: 10, feedId: 2, link: 'https://example.com/10', title: 'Ten', text: '' }]);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('parses upserts and tombstones from changes', async () => {
    respondWith({
      upserted: [{ id: 12, feed_id: 2, link: 'https://example.com/12', title: 'New', text: '' }],
      deleted_ids: [10], next_cursor: 'next', has_more: false,
    });

    await expect(getFeedItemChanges(USER, 'sync+1')).resolves.toEqual({
      upserted: [{ id: 12, feedId: 2, link: 'https://example.com/12', title: 'New', text: '' }],
      deletedIds: [10], nextCursor: 'next', hasMore: false,
    });
    expect(fetch).toHaveBeenCalledWith(
      '/api/v2/items/changes?cursor=sync%2B1&limit=100',
      expect.any(Object),
    );
  });

  it('removes an existing item if an update no longer has a usable link', async () => {
    respondWith({
      upserted: [{ id: 10, feed_id: 2, link: '', title: 'Unavailable', text: '' }],
      deleted_ids: [], next_cursor: 'next', has_more: false,
    });

    await expect(getFeedItemChanges(USER, 'saved')).resolves.toEqual({
      upserted: [], deletedIds: [10], nextCursor: 'next', hasMore: false,
    });
  });

  it('applies a timeout to item requests', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn((_input: RequestInfo | URL, init?: RequestInit) => (
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
      })
    )));

    const rejection = expect(getFeedItems(USER)).rejects.toMatchObject({
      name: 'ApiTimeoutError', timeoutMs: 100_000,
    });
    await vi.advanceTimersByTimeAsync(100_000);
    await rejection;
  });

  it('rejects malformed sync cursors', async () => {
    respondWith({ items: [], next_cursor: '', has_more: false, sync_cursor: null });
    await expect(getFeedItems(USER)).rejects.toThrow('Invalid API response');
  });

  it('deletes a feed reader item using the API item route', async () => {
    respondWithoutBody(204);

    await expect(deleteFeedItemById(10, USER)).resolves.toBeUndefined();
    expect(fetch).toHaveBeenCalledWith('/api/v1/items/10', { ...BROWSER_REQUEST, method: 'DELETE' });
  });

  it('deletes a feed using the API delete route', async () => {
    respondWithoutBody(200);

    await expect(deleteFeedById(7, USER)).resolves.toBeUndefined();
    expect(fetch).toHaveBeenCalledWith('/api/v1/delete?id=7', { ...BROWSER_REQUEST, method: 'DELETE' });
  });

  it('exposes the status of failed requests', async () => {
    respondWith(null, 401);

    await expect(deleteFeedById(7, USER)).rejects.toMatchObject({
      message: 'Request failed with 401',
      status: 401,
    });
    expect(fetch).toHaveBeenCalledWith('/api/v1/delete?id=7', { ...BROWSER_REQUEST, method: 'DELETE' });
  });
});
