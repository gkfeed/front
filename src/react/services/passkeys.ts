import { isRecord } from '../../../shared/valueGuards';
import { endpoint, request, requestJson } from './apiClient';

export function canRegisterPasskey() {
  return globalThis.isSecureContext && typeof PublicKeyCredential !== 'undefined'
    && typeof PublicKeyCredential.parseCreationOptionsFromJSON === 'function'
    && typeof PublicKeyCredential.prototype.toJSON === 'function'
    && typeof navigator.credentials?.create === 'function';
}

const credentials = endpoint('auth/credentials');

export async function listPasskeys(signal: AbortSignal) {
  const keys = await requestJson(credentials, { signal, cache: 'no-store' });
  if (!Array.isArray(keys)) throw new Error('Invalid passkeys');
  return keys.map((key: unknown) => {
    if (!isRecord(key) || typeof key.id !== 'string' || typeof key.name !== 'string'
      || typeof key.created_at !== 'string'
      || !(key.last_used_at === null || typeof key.last_used_at === 'string')) {
      throw new Error('Invalid passkey');
    }
    return { id: key.id, name: key.name, created: key.created_at, used: key.last_used_at };
  });
}

export async function deletePasskey(id: string, signal: AbortSignal) {
  await request(credentials + '/' + encodeURIComponent(id), { method: 'DELETE', signal });
}

export async function registerPasskey(name: string, signal: AbortSignal) {
  function post(step: string, body: unknown) {
    return requestJson(endpoint('auth/register/' + step), {
      method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
  }
  const options = await post('begin', { name });
  if (!isRecord(options) || !isRecord(options.publicKey)) throw new Error('Invalid registration options');
  const publicKey = PublicKeyCredential.parseCreationOptionsFromJSON(
    options.publicKey as unknown as PublicKeyCredentialCreationOptionsJSON,
  );
  const credential = await navigator.credentials.create({ publicKey, signal });
  if (!(credential instanceof PublicKeyCredential)) throw new DOMException('No passkey created', 'NotAllowedError');
  await post('finish', credential.toJSON());
}
