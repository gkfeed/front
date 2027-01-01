import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

import { sendRecommendationFeedScores } from '../telemetry/recommendationScores.js';
import { recordRecommendationEvents } from '../telemetry/recommendationLog.js';
import { handleBffRequest } from './apiRouter.js';
import { createBffClientAddressResolver } from './bffClientAddress.js';
import { toHttpErrorResponse } from './httpErrorMapping.js';
import { sendJson } from './httpResponse.js';
import { createHttpRequestContext } from './requestContext.js';
import { serveFrontend } from './staticServer.js';

export type HttpServerDependencies = {
  handleBffRequest: typeof handleBffRequest;
  serveFrontend: typeof serveFrontend;
};

const defaultDependencies: HttpServerDependencies = {
  handleBffRequest,
  serveFrontend,
};
const resolveClientAddress = createBffClientAddressResolver(process.env.BFF_TRUSTED_PROXY_CIDRS);

export function createHttpServer(
  dependencies: HttpServerDependencies = defaultDependencies,
): Server {
  return createServer((request, response) => {
    void handleHttpRequest(request, response, dependencies);
  });
}

export async function handleHttpRequest(
  request: IncomingMessage,
  response: ServerResponse,
  dependencies: HttpServerDependencies = defaultDependencies,
): Promise<void> {
  const context = createHttpRequestContext(request, response,
    request.url?.split('?')[0] === '/bff/article-summary' ? 30_000 : undefined);
  try {
    const requestUrl = new URL(request.url ?? '/', `http://${request.headers.host ?? 'localhost'}`);

    if (requestUrl.pathname === '/bff/recommendation-feed-scores') {
      if (request.method !== 'GET') {
        sendJson(response, 405, { error: { code: 'method_not_allowed', message: 'Method not allowed' } });
      } else {
        await sendRecommendationFeedScores(requestUrl, response);
      }
      return;
    }

    if (requestUrl.pathname === '/bff/recommendation-events') {
      await recordRecommendationEvents(request, response);
      return;
    }

    if (request.method === 'GET' && await dependencies.handleBffRequest(
      requestUrl,
      response,
      context,
      undefined,
      resolveClientAddress(request),
      undefined,
      undefined,
      request.headers.range,
    )) return;

    if (requestUrl.pathname.startsWith('/api/')) {
      sendJson(response, 404, { error: { code: 'not_found', message: 'Route not found' } });
      return;
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      sendJson(response, 405, { error: { code: 'method_not_allowed', message: 'Method not allowed' } });
      return;
    }

    if (requestUrl.pathname === '/bff' || requestUrl.pathname.startsWith('/bff/')) {
      sendJson(response, 404, { error: { code: 'not_found', message: 'Route not found' } });
      return;
    }

    await dependencies.serveFrontend(requestUrl.pathname, request.method === 'HEAD', response);
  } catch (error) {
    if (context.clientAborted || response.destroyed) return;
    const httpError = toHttpErrorResponse(error);
    if (httpError.code === 'internal_error') logUnexpectedError(request, error);
    sendJson(response, httpError.status, {
      error: { code: httpError.code, message: httpError.message },
    });
  } finally {
    context.dispose();
  }
}

/** Error messages can embed user URLs, so log only the error name and its stack frames. */
function logUnexpectedError(request: IncomingMessage, error: unknown): void {
  const pathname = URL.parse(request.url ?? '/', 'http://localhost')?.pathname ?? '(invalid URL)';
  const details = error instanceof Error
    ? [error.name, ...(error.stack ?? '').replace(error.message, '').split('\n')
      .filter((line) => /^\s+at /.test(line))].join('\n')
    : `Non-error value: ${typeof error}`;
  console.error(`Unexpected error in ${request.method} ${pathname}: ${details}`);
}
