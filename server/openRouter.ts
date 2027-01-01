import type { RequestExecutionContext } from './application/requestExecutionContext.js';
import { HttpRequestError } from './http/httpErrors.js';

type OpenRouterRequest = {
  url: string;
  /** Names the request in error messages. */
  label: string;
  body: unknown;
  timeoutMs: number;
  apiKey: string;
  context: RequestExecutionContext;
  fetchImplementation: typeof fetch;
};

export function openRouterError(message: string): HttpRequestError {
  return new HttpRequestError(message, 'openrouter_failed', 502);
}

export async function requestOpenRouterJson({
  url, label, body, timeoutMs, apiKey, context, fetchImplementation,
}: OpenRouterRequest): Promise<unknown> {
  const remainingMs = context.remainingMs(timeoutMs);
  if (remainingMs <= 0) throw openRouterError(`${label} timed out`);
  const signal = AbortSignal.any([context.signal, AbortSignal.timeout(remainingMs)]);
  let response: Response;
  let text: string;
  try {
    response = await fetchImplementation(url, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${apiKey}`,
        'content-type': 'application/json',
        'x-openrouter-title': 'GKFEED',
      },
      signal,
      body: JSON.stringify(body),
    });
    text = response.ok ? await response.text() : '';
  } catch {
    throw openRouterError(signal.aborted ? `${label} timed out` : `${label} request failed`);
  }
  if (!response.ok) throw openRouterError(`${label} returned HTTP ${response.status}`);
  return parseOpenRouterJson(text, `${label} returned invalid JSON`);
}

export function parseOpenRouterJson(text: string, errorMessage: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw openRouterError(errorMessage);
  }
}
