import { EventEmitter } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { handleHttpRequest } from './http/httpServer.js';
import { sendJson } from './http/httpResponse.js';
import { HttpRequestError } from './http/httpErrors.js';
import { PreviewError } from './preview/errors.js';
import { serveFrontend } from './http/staticServer.js';

describe('HTTP server composition root', () => {
  it('wires BFF routing and static serving behind the HTTP boundary', async () => {
    const handleBffRequest = vi.fn().mockResolvedValue(false);
    const serveFrontend = vi.fn(async (_pathname, _headOnly, response) => {
      sendJson(response, 200, { source: 'frontend' });
    });
    const request = createRequest('/reader', 'GET');
    const response = createResponse();

    await handleHttpRequest(request, response, { handleBffRequest, serveFrontend });

    expect(response.writeHead).toHaveBeenCalledWith(200, expect.any(Object));
    expect(response.end).toHaveBeenCalledWith(JSON.stringify({ source: 'frontend' }));
    expect(handleBffRequest).toHaveBeenCalledOnce();
    expect(handleBffRequest).toHaveBeenCalledWith(
      expect.any(URL),
      response,
      expect.any(Object),
      undefined,
      '203.0.113.10',
      undefined,
      undefined,
      undefined,
    );
    expect(serveFrontend).toHaveBeenCalledWith('/reader', false, response);
  });

  it('rejects unsupported methods before serving frontend content', async () => {
    const serveFrontend = vi.fn();
    const request = createRequest('/', 'POST');
    const response = createResponse();

    await handleHttpRequest(request, response, {
      handleBffRequest: vi.fn().mockResolvedValue(false),
      serveFrontend,
    });

    expect(response.writeHead).toHaveBeenCalledWith(405, expect.any(Object));
    expect(response.end).toHaveBeenCalledWith(JSON.stringify({
      error: { code: 'method_not_allowed', message: 'Method not allowed' },
    }));
    expect(serveFrontend).not.toHaveBeenCalled();
  });

  it('returns JSON 404 for unknown BFF paths instead of the frontend shell', async () => {
    const serveFrontend = vi.fn();
    const response = createResponse();

    await handleHttpRequest(createRequest('/bff/missing', 'GET'), response, {
      handleBffRequest: vi.fn().mockResolvedValue(false),
      serveFrontend,
    });

    expect(response.writeHead).toHaveBeenCalledWith(404, expect.any(Object));
    expect(response.end).toHaveBeenCalledWith(JSON.stringify({
      error: { code: 'not_found', message: 'Route not found' },
    }));
    expect(serveFrontend).not.toHaveBeenCalled();
  });

  it.each([
    ['youtube-comments', 'https://www.youtube.com/watch'],
    ['youtube-timecodes', 'https://www.youtube.com/watch'],
    ['youtube-comments', 'https://www.youtube.com/shorts/abcdef.ghi'],
    ['youtube-timecodes', 'https://www.youtube.com/shorts/abcdef.ghi'],
  ])('returns 400 for %s without a valid video ID in %s', async (route, url) => {
    const request = createRequest(`/bff/${route}?url=${url}`, 'GET');
    const response = createResponse();

    await handleHttpRequest(request, response);

    expect(response.writeHead).toHaveBeenCalledWith(400, expect.any(Object));
    expect(response.end).toHaveBeenCalledWith(JSON.stringify({
      error: { code: 'invalid_youtube_url', message: 'Invalid YouTube video URL' },
    }));
  });

  it('maps provider failures after BFF routing at the HTTP boundary', async () => {
    const request = createRequest('/bff/open-graph?url=https%3A%2F%2Fexample.com', 'GET');
    const response = createResponse();

    await handleHttpRequest(request, response, {
      handleBffRequest: vi.fn().mockRejectedValue(new PreviewError('Upstream failed', 'fetch_failed')),
      serveFrontend: vi.fn(),
    });

    expect(response.writeHead).toHaveBeenCalledWith(502, expect.any(Object));
    expect(response.end).toHaveBeenCalledWith(JSON.stringify({
      error: { code: 'fetch_failed', message: 'Upstream failed' },
    }));
  });

  it('maps malformed static paths after the real static transport fails', async () => {
    const root = await mkdtemp(join(tmpdir(), 'gkfeed-http-'));
    await writeFile(join(root, 'index.html'), '<!doctype html>');
    const request = createRequest('/%E0%A4%A', 'GET');
    const response = createResponse();

    try {
      await handleHttpRequest(request, response, {
        handleBffRequest: vi.fn().mockResolvedValue(false),
        serveFrontend: (pathname, headOnly, frontendResponse) => (
          serveFrontend(pathname, headOnly, frontendResponse, root)
        ),
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }

    expect(response.writeHead).toHaveBeenCalledWith(400, expect.any(Object));
    expect(response.end).toHaveBeenCalledWith(JSON.stringify({
      error: { code: 'invalid_path', message: 'Invalid path' },
    }));
  });

  describe('unexpected error logging', () => {
    afterEach(() => vi.restoreAllMocks());

    async function failWith(error: unknown, beforeFailure?: (request: IncomingMessage) => void) {
      const log = vi.spyOn(console, 'error').mockImplementation(() => {});
      const request = createRequest('/bff/open-graph?url=https://private.example/secret', 'GET');
      request.headers.authorization = 'Bearer header-secret';
      const response = createResponse();
      await handleHttpRequest(request, response, {
        handleBffRequest: vi.fn(async () => {
          beforeFailure?.(request);
          throw error;
        }),
        serveFrontend: vi.fn(),
      });
      return { log, response };
    }

    it('logs the path, error name and stack once without request data', async () => {
      const error = new TypeError('Invalid URL: https://private.example/secret\n    at https://private.example/secret');
      const { log, response } = await failWith(Object.assign(error, { input: 'https://private.example/secret' }));

      expect(response.writeHead).toHaveBeenCalledWith(500, expect.any(Object));
      expect(log).toHaveBeenCalledOnce();
      const output = log.mock.calls[0]!.join(' ');
      expect(output).toContain('GET /bff/open-graph: TypeError\n');
      expect(output).toContain('httpServer.test.ts');
      expect(output).not.toMatch(/secret|private\.example|\?/);
    });

    it.each([
      new PreviewError('Upstream failed', 'fetch_failed'),
      new HttpRequestError('Missing URL', 'missing_url', 400),
    ])('does not log expected failures: $name', async (error) => {
      const { log } = await failWith(error);
      expect(log).not.toHaveBeenCalled();
    });

    it('does not log client aborts', async () => {
      const { log, response } = await failWith(new Error('Request aborted'), (request) => request.emit('aborted'));
      expect(log).not.toHaveBeenCalled();
      expect(response.writeHead).not.toHaveBeenCalled();
    });
  });
});

function createRequest(url: string, method: string): IncomingMessage {
  const request = new EventEmitter() as IncomingMessage;
  Object.assign(request, {
    complete: true,
    headers: { host: 'localhost' },
    method,
    socket: { remoteAddress: '203.0.113.10' },
    url,
  });
  return request;
}

function createResponse(): ServerResponse & {
  writeHead: ReturnType<typeof vi.fn>;
  end: ReturnType<typeof vi.fn>;
} {
  const response = new EventEmitter() as ServerResponse & {
    writeHead: ReturnType<typeof vi.fn>;
    end: ReturnType<typeof vi.fn>;
  };
  Object.assign(response, {
    destroyed: false,
    end: vi.fn(() => {
      Object.assign(response, { writableEnded: true });
      return response;
    }),
    writableEnded: false,
    writeHead: vi.fn(),
  });
  return response;
}
