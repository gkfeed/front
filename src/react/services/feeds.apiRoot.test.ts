import { afterEach, describe, expect, it, vi } from 'vitest';

const USER = { id: 1, name: 'user' };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('development API root', () => {
  it('uses the same-origin path handled by the Vite proxy', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json([])));
    const { getAllFeeds } = await import('./feeds');

    await getAllFeeds(USER);

    expect(fetch).toHaveBeenCalledWith('/api/v1/list', expect.objectContaining({
      credentials: 'same-origin',
      redirect: 'error',
    }));
  });

  it('deletes feeds through the same-origin API root', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 200 })));
    const { deleteFeedById } = await import('./feeds');

    await deleteFeedById(7, USER);

    expect(fetch).toHaveBeenCalledWith('/api/v1/delete?id=7', expect.objectContaining({
      method: 'DELETE',
    }));
  });
});
