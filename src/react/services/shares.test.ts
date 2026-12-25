import { afterEach, describe, expect, it, vi } from 'vitest';

import { INBOX_FEED } from '../domain/inbox';
import { isCachedFeedItem } from './cachedFeedItem';
import { createInbox } from './feeds';
import { parseItemChangesPage, parseItemsSyncPage } from './feedSchemas';
import { shareItem } from './shares';

const USER = { id: 1, name: 'reader' };
const ITEM = { id: 5, feed_id: 2, link: 'https://example.com/story', title: 'Story', text: '' };
const DELIVERY = { delivery_id: 'delivery', sender_user_id: 42, note: ' Read this ', created_at: '2026-12-20T09:30:00Z' };

function respondWith(response: Response) {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const syncPage = (item: unknown) => ({ items: [item], next_cursor: '', has_more: false, sync_cursor: 'sync' });

afterEach(() => vi.unstubAllGlobals());

describe('Inbox API contract', () => {
  it('sends a share with its idempotency key', async () => {
    const fetchMock = respondWith(new Response('{}', { status: 201 }));

    await shareItem({ itemId: 5, recipientUserId: 42, note: 'Read this' }, 'key-1', USER);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect([url, init.method]).toEqual(['/api/v1/shares', 'POST']);
    expect(init.headers).toMatchObject({ 'Idempotency-Key': 'key-1' });
    expect(JSON.parse(init.body as string)).toEqual({ item_id: 5, recipient_user_id: 42, note: 'Read this' });
  });

  it('exposes the refusal status', async () => {
    respondWith(new Response('Not Found', { status: 404 }));
    await expect(shareItem({ itemId: 5, recipientUserId: 42 }, 'key-1', USER)).rejects.toMatchObject({ status: 404 });
  });

  it.each([true, false])('creates or finds the Inbox through the generic feed route (created: %s)', async (created) => {
    const result = { created, item: { id: 9, ...INBOX_FEED, userid: 1 } };
    const fetchMock = respondWith(Response.json(result));

    await expect(createInbox(USER)).resolves.toEqual(result);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/v1/add');
    expect(JSON.parse(init.body as string)).toMatchObject({ type: 'inbox' });
  });

  it('reads delivery metadata from sync and changes', () => {
    const item = { ...ITEM, delivery: DELIVERY };
    const delivery = { id: 'delivery', senderUserId: 42, note: 'Read this', createdAt: DELIVERY.created_at };

    const [synced] = parseItemsSyncPage(syncPage(item)).items;
    const [changed] = parseItemChangesPage({ upserted: [item], deleted_ids: [], next_cursor: 'next', has_more: false }).upserted;
    expect(synced?.delivery).toEqual(delivery);
    expect(changed?.delivery).toEqual(delivery);
    expect(isCachedFeedItem(synced)).toBe(true);
    expect(isCachedFeedItem({ ...synced, delivery: { id: 'delivery' } })).toBe(false);
  });

  it('accepts a share without a note and ordinary items without delivery', () => {
    const withoutNote = { ...DELIVERY, note: undefined };
    expect(parseItemsSyncPage(syncPage({ ...ITEM, delivery: withoutNote })).items[0]?.delivery).not.toHaveProperty('note');
    expect(parseItemsSyncPage(syncPage(ITEM)).items[0]).not.toHaveProperty('delivery');
    expect(() => parseItemsSyncPage(syncPage({ ...ITEM, delivery: { ...DELIVERY, sender_user_id: 'x' } }))).toThrow('Invalid API response');
  });
});
