import { useTranslation } from 'react-i18next';

import '../../styles/login.css';
import { useLoginPageModel } from '../adapters/auth/useLoginPageModel';
import { LoginForm } from '../components/LoginForm';
import { SavedLogin } from '../components/SavedLogin';

export function LoginPage() {
  const { t } = useTranslation();
  const { status, user, retrySession, logout, loginForm, canUsePasskey } = useLoginPageModel();

  if (status === 'checking') {
    return <section className="login"><div className="login__form"><p role="status">{t('auth.checking')}</p></div></section>;
  }

  if (status === 'restore-error') {
    return (
      <section className="login" aria-labelledby="login-title">
        <div className="login__form">
          <h1 id="login-title" className="page-title">{t('auth.signInTitle')}</h1>
          <p role="alert">{t('auth.restoreError')}</p>
          <div className="login__actions">
            <button type="button" className="ui-primary-button" onClick={() => void retrySession()}>{t('auth.retryRestore')}</button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="login" aria-labelledby="login-title">
      {user ? (
        <SavedLogin username={user.name} onLogout={logout} />
      ) : (
        <LoginForm {...loginForm} canUsePasskey={canUsePasskey} />
      )}
    </section>
  );
}
