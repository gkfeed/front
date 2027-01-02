import { once } from 'node:events';
import { createServer } from 'node:http';
import { connect, type AddressInfo, type Socket } from 'node:net';

import type { RequestExecutionContext } from '../application/requestExecutionContext.js';
import { resolvePublicAddress } from '../publicAddress.js';
import { PublicHttpError } from '../publicHttpError.js';

export interface GuardedProxy {
  readonly url: string;
  readonly limitExceeded: boolean;
  close(): Promise<void>;
}

/**
 * Starts a loopback CONNECT proxy for one download by an external program.
 * It only reaches public addresses and delivers at most `maxBytes` in total.
 */
export async function startGuardedProxy(
  maxBytes: number,
  context?: RequestExecutionContext,
): Promise<GuardedProxy> {
  const sockets = new Set<Socket>();
  let receivedBytes = 0;
  let limitExceeded = false;
  let closed = false;

  const server = createServer((_request, response) => {
    response.writeHead(405, { connection: 'close' }).end();
  });
  server.on('connection', track);
  server.on('connect', (request, client: Socket, head: Buffer) => {
    void openTunnel(request.url ?? '', client, head);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  // Accept failures are not fatal: the download fails or times out by itself.
  server.on('error', () => {});

  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    get limitExceeded() {
      return limitExceeded;
    },
    async close() {
      closed = true;
      const serverClosed = new Promise<void>((resolve) => server.close(() => resolve()));
      destroySockets();
      await serverClosed;
    },
  };

  async function openTunnel(authority: string, client: Socket, head: Buffer): Promise<void> {
    const target = parseConnectTarget(authority);
    if (!target) return refuse(client, '400 Bad Request');

    let address: Awaited<ReturnType<typeof resolvePublicAddress>>;
    try {
      address = await resolvePublicAddress(target.url, context);
    } catch (error) {
      const denied = error instanceof PublicHttpError && error.reason === 'private';
      return refuse(client, denied ? '403 Forbidden' : '502 Bad Gateway');
    }
    if (closed || limitExceeded || client.destroyed) {
      client.destroy();
      return;
    }

    // Connect to the checked address, so DNS cannot change the destination.
    const upstream = connect({ host: address.address, port: target.port });
    track(upstream);
    client.once('close', () => upstream.destroy());
    const refuseClient = () => refuse(client, '502 Bad Gateway');
    upstream.once('error', refuseClient);
    upstream.once('connect', () => {
      upstream.off('error', refuseClient);
      upstream.once('error', () => client.destroy());
      client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      if (head.length > 0) upstream.write(head);
      upstream.on('data', (chunk: Buffer) => {
        receivedBytes += chunk.length;
        if (receivedBytes <= maxBytes) return;
        limitExceeded = true;
        destroySockets();
      });
      upstream.pipe(client);
      client.pipe(upstream);
    });
  }

  function track(socket: Socket): void {
    sockets.add(socket);
    socket.on('error', () => {});
    socket.once('close', () => sockets.delete(socket));
    if (closed) socket.destroy();
  }

  function destroySockets(): void {
    for (const socket of sockets) socket.destroy();
  }
}

function refuse(client: Socket, status: string): void {
  client.end(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);
}

function parseConnectTarget(authority: string): { url: URL; port: number } | null {
  const match = /^(\[[\da-f:.]+\]|[\w.-]+):(\d{1,5})$/i.exec(authority);
  const port = Number(match?.[2]);
  if (!match || port < 1 || port > 65_535) return null;
  try {
    return { url: new URL(`http://${match[1]}`), port };
  } catch {
    return null;
  }
}
