import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { UserIcon } from './Icons';

export function SavedLogin({ username, onLogout }: { username: string; onLogout: () => Promise<void> }) {
  const { t } = useTranslation();
  const [isConfirmingLogout, setIsConfirmingLogout] = useState(false);

  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutFailed, setLogoutFailed] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const confirm = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);

  useEffect(() => {
    if (!isConfirmingLogout && restoreFocus.current) trigger.current?.focus();
  }, [isConfirmingLogout]);

  useEffect(() => {
    if (logoutFailed) confirm.current?.focus();
  }, [logoutFailed]);

  async function logout() {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    setLogoutFailed(false);
    try {
      await onLogout();
    } catch {
      setLogoutFailed(true);
    } finally {
      setIsLoggingOut(false);
    }
  }

  return (
    <div className="login__form login__form--saved">
      <h1 id="login-title" className="page-title">{t('auth.signedIn')}</h1>
      <div className="login__account">
        <span className="field__icon" aria-hidden="true"><UserIcon /></span>
        <span className="login__account-copy" role="status">
          {t('auth.loggedInAs')} <strong>{username}</strong>
        </span>
        {/* Hidden rather than removed, so the card keeps its height. */}
        <button
          ref={trigger}
          type="button"
          className="ui-button--secondary login__logout"
          style={{ visibility: isConfirmingLogout ? 'hidden' : undefined }}
          onClick={() => {
            restoreFocus.current = true;
            setIsConfirmingLogout(true);
          }}
        >
          {t('auth.logout')}
        </button>
      </div>
      {isConfirmingLogout ? (
        <div className="login__logout-confirmation" role="group" aria-labelledby="logout-confirmation">
          <p id="logout-confirmation">{t('auth.logoutQuestion')}</p>
          {logoutFailed ? <p className="field__error" role="alert">{t('auth.logoutError')}</p> : null}
          <div className="login__actions">
            <button type="button" className="ui-button--secondary" autoFocus disabled={isLoggingOut} onClick={() => { setIsConfirmingLogout(false); setLogoutFailed(false); }}>{t('auth.cancel')}</button>
            <button ref={confirm} type="button" className="ui-button--danger login__danger" disabled={isLoggingOut} onClick={() => void logout()}>{t('auth.logout')}</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
