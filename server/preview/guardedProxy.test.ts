import { once } from 'node:events';
import { createServer, connect, type AddressInfo, type Server, type Socket } from 'node:net';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PublicHttpError } from '../publicHttpError.js';
import { startGuardedProxy, type GuardedProxy } from './guardedProxy.js';

const resolvePublicAddress = vi.hoisted(() => vi.fn());
const actual = await vi.importActual<typeof import('../publicAddress.js')>('../publicAddress.js');
vi.mock('../publicAddress.js', () => ({ resolvePublicAddress }));

const LIMIT = 100_000;
const ESTABLISHED = 'HTTP/1.1 200 Connection Established\r\n\r\n';

let proxy: GuardedProxy;
let upstream: Server;
let upstreamPort: number;
let upstreamSockets: Socket[];
let clients: Socket[];

beforeEach(async () => {
  resolvePublicAddress.mockReset();
  resolvePublicAddress.mockResolvedValue({ address: '127.0.0.1', family: 4 });
  upstreamSockets = [];
  clients = [];
  upstream = createServer((socket) => {
    socket.on('error', () => {});
    upstreamSockets.push(socket);
  });
  upstream.listen(0, '127.0.0.1');
  await once(upstream, 'listening');
  upstreamPort = (upstream.address() as AddressInfo).port;
  proxy = await startGuardedProxy(LIMIT);
});

afterEach(async () => {
  await proxy.close();
  for (const socket of [...clients, ...upstreamSockets]) socket.destroy();
  await new Promise((resolve) => upstream.close(resolve));
});

describe('startGuardedProxy', () => {
  it('tunnels to the checked address without resolving the name again', async () => {
    upstream.on('connection', (socket) => socket.on('data', (data) => socket.end(`echo ${data}`)));

    const client = send(`CONNECT pinned.invalid:${upstreamPort} HTTP/1.1\r\n\r\nearly bytes`);

    expect(await readAll(client)).toBe(`${ESTABLISHED}echo early bytes`);
    expect(resolvePublicAddress).toHaveBeenCalledTimes(1);
    expect(resolvePublicAddress.mock.calls[0]![0].hostname).toBe('pinned.invalid');
  });

  it.each(['127.0.0.1', '2130706433', '[::1]', '[::ffff:127.0.0.1]'])(
    'refuses the internal target %s without contacting it',
    async (host) => {
      resolvePublicAddress.mockImplementation(actual.resolvePublicAddress);

      const client = send(`CONNECT ${host}:${upstreamPort} HTTP/1.1\r\n\r\n`);

      expect(await readAll(client)).toMatch(/^HTTP\/1\.1 403 /);
      expect(upstreamSockets).toHaveLength(0);
    },
  );

  it.each([
    'example.com', 'example.com:', 'example.com:0', 'example.com:65536', 'example.com:80x',
    'user@example.com:80', '::1:80', '[::1:80', '[1.2.3]:80', '999.1.1.1:80', ':80',
  ])('rejects the malformed target %s', async (target) => {
    expect(await readAll(send(`CONNECT ${target} HTTP/1.1\r\n\r\n`))).toMatch(/^HTTP\/1\.1 400 /);
    expect(resolvePublicAddress).not.toHaveBeenCalled();
  });

  it('refuses requests other than CONNECT', async () => {
    const client = send(`GET http://127.0.0.1:${upstreamPort}/ HTTP/1.1\r\nHost: example.com\r\n\r\n`);

    expect(await readAll(client)).toMatch(/^HTTP\/1\.1 405 /);
    expect(upstreamSockets).toHaveLength(0);
  });

  it('reports unresolvable and unreachable targets as a gateway error', async () => {
    resolvePublicAddress.mockRejectedValueOnce(new PublicHttpError('unresolvable'));
    expect(await readAll(send('CONNECT example.com:80 HTTP/1.1\r\n\r\n'))).toMatch(/^HTTP\/1\.1 502 /);

    const unused = createServer().listen(0, '127.0.0.1');
    await once(unused, 'listening');
    const { port } = unused.address() as AddressInfo;
    await new Promise((resolve) => unused.close(resolve));
    expect(await readAll(send(`CONNECT example.com:${port} HTTP/1.1\r\n\r\n`))).toMatch(/^HTTP\/1\.1 502 /);
  });

  it('cuts every tunnel once their combined size exceeds the limit', async () => {
    const first = await openTunnel();
    upstreamSockets[0]!.write(Buffer.alloc(LIMIT - 1));
    await vi.waitFor(() => expect(first.bytesRead).toBe(ESTABLISHED.length + LIMIT - 1));
    expect(proxy.limitExceeded).toBe(false);

    const second = await openTunnel();
    upstreamSockets[1]!.write(Buffer.alloc(2));
    await Promise.all([closed(first), closed(second)]);

    expect(proxy.limitExceeded).toBe(true);
    expect(second.bytesRead).toBe(ESTABLISHED.length);

    await closed(send(`CONNECT example.com:${upstreamPort} HTTP/1.1\r\n\r\n`));
    expect(upstreamSockets).toHaveLength(2);
  });

  it('closes the other side when the client or the upstream goes away', async () => {
    const first = await openTunnel();
    first.destroy();
    await closed(upstreamSockets[0]!);

    const second = await openTunnel();
    upstreamSockets[1]!.resetAndDestroy();
    await closed(second);
  });

  it('releases all sockets and the port on close', async () => {
    const tunnel = await openTunnel();
    const idle = send('');
    await once(idle, 'connect');

    await proxy.close();

    await Promise.all([closed(tunnel), closed(idle), closed(upstreamSockets[0]!)]);
    const [error] = await once(connect(Number(new URL(proxy.url).port), '127.0.0.1'), 'error');
    expect(error).toMatchObject({ code: 'ECONNREFUSED' });
  });

  it('does not connect when the lookup finishes after close', async () => {
    let finishLookup!: (address: { address: string; family: 4 }) => void;
    resolvePublicAddress.mockReturnValue(new Promise((resolve) => { finishLookup = resolve; }));
    const client = send(`CONNECT example.com:${upstreamPort} HTTP/1.1\r\n\r\n`);
    await vi.waitFor(() => expect(resolvePublicAddress).toHaveBeenCalled());

    await proxy.close();
    finishLookup({ address: '127.0.0.1', family: 4 });
    await closed(client);
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(upstreamSockets).toHaveLength(0);
  });
});

function send(request: string): Socket {
  const client = connect(Number(new URL(proxy.url).port), '127.0.0.1');
  client.on('error', () => {});
  client.write(request);
  clients.push(client);
  return client;
}

async function openTunnel(): Promise<Socket> {
  const expectedUpstreams = upstreamSockets.length + 1;
  const client = send(`CONNECT example.com:${upstreamPort} HTTP/1.1\r\n\r\n`);
  expect(String((await once(client, 'data'))[0])).toBe(ESTABLISHED);
  client.resume();
  await vi.waitFor(() => expect(upstreamSockets).toHaveLength(expectedUpstreams));
  upstreamSockets.at(-1)!.resume();
  return client;
}

async function readAll(client: Socket): Promise<string> {
  let received = '';
  for await (const chunk of client) received += chunk;
  return received;
}

async function closed(socket: Socket): Promise<void> {
  socket.resume();
  if (!socket.closed) await new Promise((resolve) => socket.once('close', resolve));
}
