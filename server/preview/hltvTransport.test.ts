import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { readFile, stat } from 'node:fs/promises';
import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { gzipSync } from 'node:zlib';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createDetachedRequestExecutionContext } from '../application/requestExecutionContext.js';
import { fetchHltvPageViaAria2c, MAX_HLTV_RESPONSE_BYTES } from './hltvTransport.js';

// "localhost" stands in for the public site. Other names and addresses, including
// 127.0.0.1, go through the real check.
vi.mock('../publicAddress.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../publicAddress.js')>();
  return {
    ...actual,
    resolvePublicAddress: async (...args: Parameters<typeof actual.resolvePublicAddress>) => (
      args[0].hostname === 'localhost'
        ? { address: '127.0.0.1', family: 4 }
        : actual.resolvePublicAddress(...args)
    ),
  };
});

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>();
  return { ...actual, stat: vi.fn(actual.stat) };
});

const hasAria2c = spawnSync('aria2c', ['--version']).status === 0;
const suite = hasAria2c
  ? 'fetchHltvPageViaAria2c with the real aria2c'
  : 'fetchHltvPageViaAria2c with the real aria2c (skipped: aria2c is not installed)';

describe.skipIf(!hasAria2c)(suite, () => {
  let site: Server;
  let internal: Server;
  let internalHits: number;
  let sentBytes: number;
  let respond: (response: ServerResponse, path: string) => void;

  beforeEach(async () => {
    internalHits = 0;
    sentBytes = 0;
    site = createServer((request, response) => respond(response, request.url ?? ''));
    internal = createServer((_request, response) => {
      internalHits += 1;
      response.end('internal secret');
    });
    for (const server of [site, internal]) {
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
    }
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    for (const server of [site, internal]) {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('follows a public redirect and saves cookies', async () => {
    respond = (response, path) => {
      if (path === '/short') response.writeHead(302, { location: '/canonical' }).end();
      else response.writeHead(200, { 'set-cookie': 'session=abc; Max-Age=600' }).end('match page');
    };

    const page = await fetchHltvPageViaAria2c(siteUrl('/short'));

    expect(page.html).toBe('match page');
    expect(await readFile(page.cookiesPath!, 'utf8')).toMatch(/session\tabc/);
    await page.cleanup();
  });

  it('does not follow a redirect to an internal address', async () => {
    respond = (response) => response.writeHead(302, { location: serverUrl(internal, '127.0.0.1') }).end();

    await expect(fetchHltvPageViaAria2c(siteUrl('/')))
      .rejects.toMatchObject({ kind: 'fetch_failed', message: 'The HLTV page could not be fetched' });
    expect(internalHits).toBe(0);
  });

  it('ignores proxy variables from the environment', async () => {
    const otherProxy = serverUrl(internal, '127.0.0.1');
    vi.stubEnv('http_proxy', otherProxy);
    vi.stubEnv('no_proxy', 'localhost');
    respond = (response) => response.end('match page');

    const page = await fetchHltvPageViaAria2c(siteUrl('/'));

    expect(page.html).toBe('match page');
    expect(internalHits).toBe(0);
    await page.cleanup();
  });

  it('accepts a page of exactly the maximum size', async () => {
    respond = (response) => response.end(Buffer.alloc(MAX_HLTV_RESPONSE_BYTES, 0x61));

    const page = await fetchHltvPageViaAria2c(siteUrl('/'));

    expect(page.html).toHaveLength(MAX_HLTV_RESPONSE_BYTES);
    await page.cleanup();
  });

  it('rejects a page just above the maximum size', async () => {
    respond = (response) => response.end(Buffer.alloc(MAX_HLTV_RESPONSE_BYTES + 1));

    await expect(fetchHltvPageViaAria2c(siteUrl('/')))
      .rejects.toMatchObject({ kind: 'response_too_large' });
  });

  it('stops an oversized download early', async () => {
    const total = 300_000_000;
    const chunk = Buffer.alloc(1_000_000);
    respond = (response) => {
      const write = () => {
        while (sentBytes < total && !response.destroyed) {
          sentBytes += chunk.length;
          if (!response.write(chunk)) return response.once('drain', write);
        }
        response.end();
      };
      write();
    };

    await expect(fetchHltvPageViaAria2c(siteUrl('/')))
      .rejects.toMatchObject({ kind: 'response_too_large' });
    // Socket buffers hold a few more megabytes than the proxy lets through.
    expect(sentBytes).toBeLessThan(50_000_000);
  });

  it('bounds the file when a small gzip response expands', async () => {
    const compressed = gzipSync(Buffer.alloc(100_000_000));
    respond = (response) => response.writeHead(200, { 'content-encoding': 'gzip' }).end(compressed);

    await expect(fetchHltvPageViaAria2c(siteUrl('/')))
      .rejects.toMatchObject({ kind: 'response_too_large' });
    const file = await vi.mocked(stat).mock.results.at(-1)!.value;
    expect(file.size).toBeLessThan(MAX_HLTV_RESPONSE_BYTES * 2.5);
  });

  it('releases the connection when the request is aborted', async () => {
    const controller = new AbortController();
    const context = { ...createDetachedRequestExecutionContext(), signal: controller.signal };
    let connectionClosed: Promise<unknown> | undefined;
    respond = (response) => {
      connectionClosed = once(response, 'close');
      response.write('partial');
      controller.abort();
    };

    await expect(fetchHltvPageViaAria2c(siteUrl('/'), context))
      .rejects.toMatchObject({ kind: 'fetch_failed' });
    await connectionClosed;
  });

  function siteUrl(path: string): URL {
    return new URL(path, serverUrl(site, 'localhost'));
  }
});

function serverUrl(server: Server, host: string): string {
  return `http://${host}:${(server.address() as AddressInfo).port}/`;
}
