import { isOpenGraphPreview } from '../../shared/previewGuards';
import { isRecord } from '../../shared/valueGuards';
import { parseFeeds, parseItemsSyncPage } from '../react/services/feedSchemas';
import { deleteFeedItemsCache } from '../react/services/feedItemsCache';

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const values = new Map(Object.entries(initial));
  return {
    get length() { return values.size; },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => { values.delete(key); },
    setItem: (key, value) => { values.set(key, String(value)); },
  };
}

export async function installReaderFixture(): Promise<string> {
  const name = location.pathname.startsWith('/__verify/')
    ? location.pathname.split('/')[2] ?? ''
    : new URLSearchParams(location.search).get('fixture') ?? '';
  if (!/^[a-zA-Z0-9_-]+(?:\.local)?$/.test(name)) {
    throw new Error('Use ?fixture=<name> matching a JSON file in dev/reader-fixtures.');
  }
  const nativeFetch = window.fetch.bind(window);
  const response = await nativeFetch(`/__fixtures/${name}.json`, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Reader fixture "${name}" was not found.`);
  // Absolute same-origin media URLs pass through the real production parsers.
  const raw: unknown = JSON.parse((await response.text()).replaceAll('{{origin}}', location.origin));
  if (!isRecord(raw)) throw new Error('A fixture must be an API item or an object containing items.');
  let items = Array.isArray(raw.items) ? raw.items : [raw];
  const snapshot = parseItemsSyncPage({
    items, next_cursor: '', has_more: false, sync_cursor: 'fixture-sync',
  });
  if (snapshot.items.length !== items.length) throw new Error('Fixture items must have nonempty links.');
  if (new Set(snapshot.items.map((item) => item.id)).size !== items.length) {
    throw new Error('Fixture item IDs must be unique.');
  }
  let feeds = parseFeeds(raw.feeds ?? [...new Set(snapshot.items.map((item) => item.feedId))].map((id) => ({
    id, title: `Fixture feed ${id}`, type: 'rss', url: 'https://example.com/fixture-feed',
  })));
  const previews = raw.previews ?? {};
  const responses = raw.responses ?? {};
  if (!isRecord(previews) || !Object.values(previews).every(isOpenGraphPreview) || !isRecord(responses)) {
    throw new Error('Invalid fixture previews or responses.');
  }
  const username = `__verification__:${name}`;
  // The fixture uses tab-local preferences and a mocked session.
  Object.defineProperty(window, 'localStorage', { configurable: true, value: memoryStorage() });
  Object.defineProperty(window, 'sessionStorage', { configurable: true, value: memoryStorage() });
  await deleteFeedItemsCache(username);
  const diagnostics = { name, itemIds: snapshot.items.map((item) => item.id), requests: [] as string[], blockedRequests: [] as string[] };
  Object.defineProperty(window, '__readerFixture', { configurable: true, value: diagnostics });
  document.documentElement.dataset.readerFixture = name;
  const basename = `/__verify/${name}`;
  if (!location.pathname.startsWith('/__verify/')) {
    const search = new URLSearchParams(location.search);
    search.delete('fixture');
    const query = search.size ? `?${search}` : '';
    history.replaceState(null, '', `${basename}${location.pathname}${query}${location.hash}`);
  }

  window.fetch = async (input, init) => {
    const request = new Request(input, init);
    request.signal.throwIfAborted();
    const url = new URL(request.url, location.href);
    if (url.origin === location.origin && url.pathname.startsWith('/__fixtures/')) {
      return nativeFetch(input, init);
    }
    const route = `${request.method} ${url.pathname}`;
    diagnostics.requests.push(route);
    const json = (value: unknown) => Response.json(value);
    if (request.method === 'GET') {
      if (url.pathname === '/api/v2/me') return json({ id: 1, name: username });
      if (url.pathname === '/api/v1/list') return json(feeds);
      if (url.pathname === '/api/v1/auth/credentials') return json(responses[url.pathname] ?? []);
      if (url.pathname === '/api/v2/items/sync') {
        return json({ items, next_cursor: '', has_more: false, sync_cursor: 'fixture-sync' });
      }
      if (url.pathname === '/api/v2/items/changes') {
        return json({ upserted: [], deleted_ids: [], next_cursor: 'fixture-sync', has_more: false });
      }
      const configured = responses[`${url.pathname}${url.search}`] ?? responses[url.pathname];
      if (configured !== undefined) return json(configured);
      if (url.pathname === '/bff/recommendation-feed-scores') {
        return json({ classificationVersion: 2, viewedThresholdMs: 20000, feeds: [] });
      }
      if (url.pathname === '/bff/open-graph') {
        const link = url.searchParams.get('url') ?? '';
        const item = snapshot.items.find((candidate) => candidate.link === link);
        return json(previews[link] ?? {
          url: link, title: item?.title ?? null, description: null, image: null,
          video: null, siteName: null, type: 'article', providerData: null,
        });
      }
    }
    if (request.method === 'POST' && url.pathname === '/bff/recommendation-events') {
      const body = await request.json() as { events: unknown[] };
      return json({ accepted: body.events.length });
    }
    if (route === 'POST /api/v1/add') {
      const { type } = await request.json() as { type?: unknown };
      if (type === 'inbox') {
        const existing = feeds.find((feed) => feed.type === 'inbox');
        const inbox = existing ?? { id: Math.max(0, ...feeds.map((feed) => feed.id)) + 1, title: 'Inbox', type: 'inbox', url: '' };
        if (!existing) feeds = [...feeds, inbox];
        return json({ created: !existing, item: { ...inbox, userid: 1 } });
      }
    }
    // Recipient 404 has no Inbox, so the refusal can be inspected too.
    if (route === 'POST /api/v1/shares') {
      const share = await request.json() as { item_id: number; recipient_user_id: number; note?: string };
      if (share.recipient_user_id === 404) return new Response('Not Found', { status: 404 });
      return Response.json({
        delivery_id: '00000000-0000-4000-8000-000000000001', sender_user_id: 1,
        ...share, item_id: 9001, feed_id: 9000, created_at: new Date().toISOString(),
      }, { status: 201 });
    }
    if (request.method === 'PATCH' && /^\/api\/v2\/feeds\/\d+$/.test(url.pathname)) {
      const { url: nextUrl } = await request.json() as { url: string };
      const nameOf = (value: string) => /^https:\/\/(?:www\.)?instagram\.com\/([^/?#]+)/i.exec(value)?.[1]?.toLowerCase();
      const nextName = nameOf(nextUrl);
      // New names ending in these suffixes show the API's refusals.
      const refusal = /_(404|405|409)$/.exec(nextName ?? '')?.[1];
      if (refusal) return Response.json({ error: 'refused', message: 'Fixture refusal' }, { status: Number(refusal) });
      const oldName = nameOf(feeds.find((feed) => feed.id === Number(url.pathname.split('/').at(-1)))?.url ?? '');
      if (!oldName || !nextName) return Response.json({ error: 'not_found', message: 'Resource not found' }, { status: 404 });
      const updated = feeds.filter((feed) => nameOf(feed.url) === oldName).map((feed) => ({
        ...feed, url: nextUrl, title: feed.title.toLowerCase() === oldName ? nextName : feed.title,
      }));
      feeds = feeds.map((feed) => updated.find(({ id }) => id === feed.id) ?? feed);
      return json(updated);
    }
    if (request.method === 'DELETE' && /^\/api\/v1\/items\/\d+$/.test(url.pathname)) {
      const id = Number(url.pathname.split('/').at(-1));
      items = items.filter((item) => isRecord(item) && item.id !== id);
      return json({});
    }
    if (request.method === 'DELETE' && url.pathname === '/api/v1/delete') {
      feeds = feeds.filter((feed) => feed.id !== Number(url.searchParams.get('id')));
      return json({});
    }
    diagnostics.blockedRequests.push(route);
    console.error(`Fixture "${name}" has no response for ${route}. Add it to responses.`);
    return Response.json({ error: `Unmocked fixture request: ${route}` }, { status: 501 });
  };
  return basename;
}
