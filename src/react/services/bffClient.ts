import { DEFAULT_REQUEST_TIMEOUT_MS } from '../platform/requestTimeout';
import { requestJson } from './httpRequest';
import { tikTokDiagnostic } from './readerDiagnostics';

export class BffHttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly endpoint: string,
  ) {
    super(message);
    this.name = 'BffHttpError';
  }
}

export class BffResponseError extends Error {
  constructor(
    message: string,
    readonly endpoint: string,
    readonly status?: number,
    readonly reason: 'invalid-json' | 'invalid-shape' = 'invalid-shape',
  ) {
    super(message);
    this.name = 'BffResponseError';
  }
}

export class BffTimeoutError extends Error {
  constructor(
    readonly endpoint: string,
    readonly timeoutMs: number,
  ) {
    super(`BFF request timed out after ${timeoutMs}ms`);
    this.name = 'BffTimeoutError';
  }
}

export function isTransientBffError(error: unknown): boolean {
  return error instanceof BffTimeoutError || error instanceof TypeError
    || (error instanceof BffHttpError && (error.status === 429 || error.status >= 500));
}

type BffJsonRequest<T> = {
  endpoint: string;
  input: string;
  search?: URLSearchParams;
  resourceName: string;
  httpErrorName?: string;
  validate: (value: unknown) => value is T;
  signal?: AbortSignal;
  timeoutMs?: number;
};

export type AbortablePreviewLoader<T> = (url: string, signal: AbortSignal) => Promise<T>;

export function createBffUrlLoader<T>(options: Omit<BffJsonRequest<T>, 'input' | 'signal' | 'search'>) {
  return async (input: string, signal?: AbortSignal): Promise<T> =>
    requestBffJson({ ...options, input, signal });
}

export async function requestBffJson<T>({
  endpoint,
  input,
  search,
  resourceName,
  httpErrorName = resourceName,
  validate,
  signal,
  timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
}: BffJsonRequest<T>): Promise<T> {
  const requestUrl = `${endpoint}?${search ?? `url=${encodeURIComponent(input)}`}`;
  const responseError = (reason: BffResponseError['reason']) => (status: number) =>
    new BffResponseError(`Invalid ${resourceName} response`, endpoint, status, reason);
  return requestJson<T>(requestUrl, { signal }, {
    timeoutMs,
    createHttpError: (status) => new BffHttpError(
      `${httpErrorName} request failed with ${status}`,
      status,
      endpoint,
    ),
    inspectHttpError: import.meta.env.DEV && endpoint === '/bff/tiktok-playback'
      ? (response) => {
        void response.clone().json().then((body: unknown) => {
          const value = body as { error?: { code?: unknown } } | null;
          const code = value?.error?.code;
          if (typeof code === 'string' && /^[a-z_]{1,40}$/.test(code)) {
            tikTokDiagnostic('metadata-error-code', input, `${response.status}:${code}`);
          }
        }).catch(() => undefined);
      } : undefined,
    createTimeoutError: (normalizedTimeoutMs) => new BffTimeoutError(endpoint, normalizedTimeoutMs),
    createInvalidJsonError: responseError('invalid-json'),
    validate,
    createInvalidResponseError: responseError('invalid-shape'),
  });
}
