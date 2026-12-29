import { createContext } from 'react';
import type { Credentials, SessionUser } from '../types';

export type AuthStatus = 'checking' | 'authenticated' | 'anonymous' | 'restore-error';

export interface AuthContextValue {
  user: SessionUser | null;
  status: AuthStatus;
  passwordLogin?: boolean;
  authenticate: (credentials: Credentials) => Promise<void>;
  authenticateWithPasskey: () => Promise<void>;
  canUsePasskey: boolean;
  retryRestore: () => Promise<boolean>;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
