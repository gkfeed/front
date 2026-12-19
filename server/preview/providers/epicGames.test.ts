import { Readable } from 'node:stream';
import { beforeEach, expect, it, vi } from 'vitest';

const requestPublicHttp = vi.hoisted(() => vi.fn());
vi.mock('../../publicHttp.js', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../publicHttp.js')>(),
  requestPublicHttp,
}));

import { fetchOpenGraph } from '../openGraph.js';

const gameUrl = 'https://store.epicgames.com/en-US/p/strange-antiquities-e37660';
const image = 'https://cdn1.epicgames.com/strange-antiquities-wide.png';

beforeEach(() => {
  requestPublicHttp.mockReset();
});

it('uses the wide catalog cover for the game matching the store link', async () => {
  const elements = [
    { title: 'Unrelated game', productSlug: 'other-game', keyImages: [{ type: 'OfferImageWide', url: 'https://cdn1.epicgames.com/other.png' }] },
    {
      title: 'Strange Antiquities',
      offerMappings: [{ pageSlug: 'strange-antiquities-e37660' }],
      keyImages: [{ type: 'OfferImageTall', url: 'https://cdn1.epicgames.com/portrait.png' }, { type: 'OfferImageWide', url: image }],
    },
  ];
  requestPublicHttp.mockResolvedValueOnce({
    status: 200,
    headers: { 'content-type': 'application/json' },
    body: Readable.from([Buffer.from(JSON.stringify({ data: { Catalog: { searchStore: { elements } } } }))]),
  });

  await expect(fetchOpenGraph(gameUrl)).resolves.toMatchObject({
    url: gameUrl,
    title: 'Strange Antiquities',
    image,
    type: 'product',
  });
  expect(requestPublicHttp).toHaveBeenCalledOnce();
});

it('falls back to the product page when an older giveaway leaves the catalog', async () => {
  requestPublicHttp.mockResolvedValueOnce({
    status: 200,
    headers: { 'content-type': 'application/json' },
    body: Readable.from([Buffer.from('{"data":{"Catalog":{"searchStore":{"elements":[]}}}}')]),
  }).mockResolvedValueOnce({
    status: 200,
    url: new URL(gameUrl),
    headers: { 'content-type': 'text/html' },
    body: Readable.from([Buffer.from(`<head><meta property="og:image" content="${image}"></head>`)]),
  });

  await expect(fetchOpenGraph(gameUrl)).resolves.toMatchObject({ image, type: 'product' });
  expect(requestPublicHttp).toHaveBeenCalledTimes(2);
});
