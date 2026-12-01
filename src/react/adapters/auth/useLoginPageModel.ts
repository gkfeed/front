import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router';

import { useLoginForm } from '../../hooks/useLoginForm';
import { getRedirectTarget } from '../../state/routes';
import { useAuth } from '../../state/useAuth';

export function useLoginPageModel() {
  const { user, status, authenticate, authenticateWithPasskey, canUsePasskey, retryRestore, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const redirectTo = getRedirectTarget(location.state);
  const onAuthenticated = useCallback(() => {
    navigate(redirectTo, { replace: true });
  }, [navigate, redirectTo]);
  const retrySession = useCallback(async () => {
    if (await retryRestore()) onAuthenticated();
  }, [onAuthenticated, retryRestore]);
  const loginForm = useLoginForm({ authenticate, authenticateWithPasskey, onAuthenticated });

  return { user, status, retrySession, logout, loginForm, canUsePasskey };
}
