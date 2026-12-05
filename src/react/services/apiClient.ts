import type { SessionUser } from '../types';
import { DEFAULT_REQUEST_TIMEOUT_MS } from '../platform/requestTimeout';
import {
  requestJson as requestJsonTransport,
  requestResponse,
  type HttpRequestOptions,
} from './httpRequest';

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'ApiError';
  }
}

export class ApiTimeoutError extends Error {
  constructor(readonly timeoutMs: number) {
    super(`Request timed out after ${timeoutMs}ms`);
    this.name = 'ApiTimeoutError';
  }
}

export const endpoint = (path: string): string => `/api/v1/${path}`;
export const v2Endpoint = (path: string): string => `/api/v2/${path}`;
export const itemsEndpoint = (path: string): string => v2Endpoint(`items/${path}`);

export function requireSessionUser(user: SessionUser | null): void {
  if (!user) throw new ApiError('Login required', 401);
}

const apiRequestOptions: HttpRequestOptions = {
  timeoutMs: DEFAULT_REQUEST_TIMEOUT_MS,
  createHttpError: (status) => new ApiError(`Request failed with ${status}`, status),
  createTimeoutError: (timeoutMs) => new ApiTimeoutError(timeoutMs),
};

export type ApiRequestOptions = {
  timeoutMs?: number | null;
};

export async function request(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  return requestResponse(input, { ...init, credentials: 'same-origin', redirect: 'error' }, apiRequestOptions);
}

export async function requestJson(
  input: RequestInfo | URL,
  init: RequestInit = {},
  options: ApiRequestOptions = {},
): Promise<unknown> {
  return requestJsonTransport(input, { ...init, credentials: 'same-origin', redirect: 'error' }, {
    ...apiRequestOptions,
    ...options,
  });
}

export async function postJson(
  path: string,
  body: unknown,
  user: SessionUser | null,
): Promise<void> {
  requireSessionUser(user);
  await request(endpoint(path), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}
