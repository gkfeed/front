import { afterEach, describe, expect, it, vi } from 'vitest';

import { probeKickStream } from './kickLiveProbe';

afterEach(() => vi.unstubAllGlobals());

function stubResponse(body: unknown, status = 200) {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(body, { status })));
}

describe('Kick live probe', () => {
  it('returns the current title of a live stream', async () => {
    stubResponse({ data: { id: 1, session_title: 'Tournament final' } });
    await expect(probeKickStream('some_channel')).resolves.toEqual({ title: 'Tournament final' });
  });

  it.each([
    ['an offline channel', { data: null }, 200],
    ['a missing channel', { error: 'Not Found' }, 404],
  ])('reports %s as offline', async (_name, body, status) => {
    stubResponse(body, status);
    await expect(probeKickStream('some_channel')).resolves.toBeNull();
  });

  it.each([
    ['a blocked request', {}, 403],
    ['an unexpected response', { error: 'changed' }, 200],
  ])('rejects %s', async (_name, body, status) => {
    stubResponse(body, status);
    await expect(probeKickStream('some_channel')).rejects.toThrow();
  });
});
