import { useCallback, useEffect, useRef, useState } from 'react';

import type { AuthApplicationPort } from '../features/featurePorts';
import type { Credentials, SessionUser } from '../types';
import type { AuthContextValue, AuthStatus } from './authContext';
import { removeStored } from '../platform/storage';

// Older versions stored credentials here. Sessions now use a browser cookie.
export const AUTH_STORAGE_KEY = 'gkfeed.credentials';

interface AuthSessionState {
  user: SessionUser | null;
  status: AuthStatus;
  passwordLogin?: boolean;
}

export function useAuthSession(auth: AuthApplicationPort): AuthContextValue {
  const operation = useRef<AbortController | null>(null);
  const [session, setSession] = useState<AuthSessionState>({ user: null, status: 'checking' });

  const run = useCallback(async (action: (signal: AbortSignal) => Promise<SessionUser | null>, passwordLogin = false) => {
    if (operation.current) throw new DOMException('Session request already in progress', 'InvalidStateError');
    const controller = new AbortController();
    operation.current = controller;
    try {
      const user = await action(controller.signal);
      controller.signal.throwIfAborted();
      setSession({ user, passwordLogin, status: user ? 'authenticated' : 'anonymous' });
      return user;
    } finally {
      if (operation.current === controller) operation.current = null;
    }
  }, []);

  const restore = useCallback(async () => {
    try {
      return Boolean(await run(auth.restoreSession));
    } catch (error) {
      if (!(error instanceof DOMException && (error.name === 'AbortError' || error.name === 'InvalidStateError'))) {
        setSession({ user: null, status: 'restore-error' });
      }
      return false;
    }
  }, [auth, run]);

  useEffect(() => {
    removeStored(AUTH_STORAGE_KEY);
    void restore();
    return () => {
      operation.current?.abort();
      operation.current = null;
    };
  }, [restore]);

  const retryRestore = useCallback(() => {
    setSession({ user: null, status: 'checking' });
    return restore();
  }, [restore]);

  const authenticate = useCallback(async (credentials: Credentials) => {
    await run((signal) => auth.loginWithPassword(credentials, signal), true);
  }, [auth, run]);
  const authenticateWithPasskey = useCallback(async () => {
    await run(auth.loginWithPasskey);
  }, [auth, run]);
  const logout = useCallback(async () => {
    await run(async (signal) => {
      await auth.logoutSession(signal);
      return null;
    });
  }, [auth, run]);

  return { ...session, authenticate, authenticateWithPasskey, canUsePasskey: auth.canUsePasskey(), retryRestore, logout };
}
