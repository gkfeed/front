import { useTranslation } from 'react-i18next';

import '../../styles/login.css';
import { useLoginPageModel } from '../adapters/auth/useLoginPageModel';
import { LoginForm } from '../components/LoginForm';
import { SavedLogin } from '../components/SavedLogin';
import { StateMessage } from '../components/StateMessage';

export function LoginPage() {
  const { t } = useTranslation();
  const { status, user, retrySession, logout, loginForm, canUsePasskey } = useLoginPageModel();

  if (status === 'checking') {
    return <section className="login"><div className="login__form"><p role="status">{t('auth.checking')}</p></div></section>;
  }

  if (status === 'restore-error') {
    return (
      <section className="login" aria-labelledby="login-title">
        <h1 id="login-title" className="page-title">{t('auth.signInTitle')}</h1>
        <StateMessage kind="error" title={t('auth.restoreError')} message={t('app.loadErrorHint')}>
          <button type="button" className="ui-button--secondary" onClick={() => void retrySession()}>{t('live.tryAgain')}</button>
        </StateMessage>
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
