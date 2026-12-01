import { isRecord } from '../../../shared/valueGuards';
import type { Credentials, SessionUser } from '../types';
import { ApiError, request, requestJson, v2Endpoint } from './apiClient';

function parseUser(value: unknown): SessionUser {
  if (!isRecord(value) || typeof value.id !== 'number' || !Number.isSafeInteger(value.id)
    || value.id <= 0 || typeof value.name !== 'string' || value.name.length === 0) {
    throw new Error('Invalid session user');
  }
  return { id: value.id, name: value.name };
}

function loginRequest(path: string, body: unknown, signal: AbortSignal) {
  return requestJson(v2Endpoint(path), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
}

export async function restoreSession(signal: AbortSignal): Promise<SessionUser | null> {
  try {
    return parseUser(await requestJson(v2Endpoint('me'), { signal, cache: 'no-store' }));
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

export async function loginWithPassword(credentials: Credentials, signal: AbortSignal): Promise<SessionUser> {
  return parseUser(await loginRequest('sessions', credentials, signal));
}

export function canUsePasskey(): boolean {
  return globalThis.isSecureContext && typeof PublicKeyCredential !== 'undefined'
    && typeof PublicKeyCredential.parseRequestOptionsFromJSON === 'function'
    && typeof PublicKeyCredential.prototype.toJSON === 'function';
}

export async function loginWithPasskey(signal: AbortSignal): Promise<SessionUser> {
  if (!canUsePasskey()) throw new Error('Passkey login is unavailable in this browser');
  const assertion = await requestJson(v2Endpoint('sessions/passkey/begin'), { method: 'POST', signal });
  if (!isRecord(assertion) || !isRecord(assertion.publicKey) || typeof assertion.publicKey.challenge !== 'string') {
    throw new Error('Invalid passkey assertion options');
  }
  const publicKey = PublicKeyCredential.parseRequestOptionsFromJSON(
    assertion.publicKey as unknown as PublicKeyCredentialRequestOptionsJSON,
  );
  const credential = await navigator.credentials.get({ publicKey, signal });
  if (!(credential instanceof PublicKeyCredential)) throw new DOMException('No passkey selected', 'NotAllowedError');
  return parseUser(await loginRequest('sessions/passkey/finish', credential.toJSON(), signal));
}

export async function logoutSession(signal: AbortSignal): Promise<void> {
  await request(v2Endpoint('sessions/current'), { method: 'DELETE', signal });
}
