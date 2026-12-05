// @vitest-environment jsdom

import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { restoreLocalStorage, stubLocalStorage } from '../testUtils';
import { AUTH_STORAGE_KEY } from './authStorage';
import { useAuthSession } from './authSession';

const user = { id: 1, name: 'alice' };
const credentials = { username: 'alice', password: 'secret' };

afterEach(() => {
  cleanup();
  restoreLocalStorage();
});

function createAuth() {
  return {
    restoreSession: vi.fn().mockResolvedValue(null),
    loginWithPassword: vi.fn().mockResolvedValue(user),
    loginWithPasskey: vi.fn().mockResolvedValue(user),
    logoutSession: vi.fn().mockResolvedValue(undefined),
    canUsePasskey: () => true,
  };
}

it('removes legacy storage before checking the cookie, even if restoration fails', async () => {
  const storage = stubLocalStorage();
  storage.set(AUTH_STORAGE_KEY, JSON.stringify(credentials));
  const auth = createAuth();
  auth.restoreSession.mockImplementation(async () => {
    expect(storage.has(AUTH_STORAGE_KEY)).toBe(false);
    throw new Error('Offline');
  });
  const { result } = renderHook(() => useAuthSession(auth));

  await waitFor(() => expect(result.current.status).toBe('restore-error'));
  expect(result.current.user).toBeNull();
  expect(auth.loginWithPassword).not.toHaveBeenCalled();
  expect(storage.has(AUTH_STORAGE_KEY)).toBe(false);
});

it('serializes cookie mutations while a sign-in is pending', async () => {
  const auth = createAuth();
  let finishLogin!: (value: typeof user) => void;
  auth.loginWithPassword.mockReturnValue(new Promise<typeof user>((resolve) => { finishLogin = resolve; }));
  const { result } = renderHook(() => useAuthSession(auth));
  await waitFor(() => expect(result.current.status).toBe('anonymous'));

  await act(async () => {
    const pending = result.current.authenticate(credentials);
    await expect(result.current.authenticateWithPasskey()).rejects.toMatchObject({ name: 'InvalidStateError' });
    await expect(result.current.logout()).rejects.toMatchObject({ name: 'InvalidStateError' });
    finishLogin(user);
    await pending;
  });
  expect(auth.loginWithPasskey).not.toHaveBeenCalled();
  expect(auth.logoutSession).not.toHaveBeenCalled();
  expect(result.current.user).toEqual(user);
});

it('keeps the active account until server logout succeeds', async () => {
  const auth = createAuth();
  auth.restoreSession.mockResolvedValue(user);
  auth.logoutSession.mockRejectedValueOnce(new Error('Offline'));
  const { result } = renderHook(() => useAuthSession(auth));
  await waitFor(() => expect(result.current.user).toEqual(user));

  await act(async () => { await expect(result.current.logout()).rejects.toThrow('Offline'); });
  expect(result.current.user).toEqual(user);
  await act(async () => { await result.current.logout(); });
  expect(result.current.status).toBe('anonymous');
  expect(result.current.user).toBeNull();
});
