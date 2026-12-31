import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { usePasskeys } from '../hooks/usePasskeys';
import { readStored, writeStored } from '../platform/storage';
import { useAuth } from '../state/useAuth';
import { CrossIcon } from './Icons';
import '../../styles/passkeys.css';

export function PasskeyReminder() {
  const { user, passwordLogin } = useAuth();
  return user && passwordLogin ? <Reminder key={user.id} userId={user.id} /> : null;
}

function Reminder({ userId }: { userId: number }) {
  const { pathname } = useLocation();
  const key = 'gkfeed.hidePasskeyReminder.' + userId;
  const [dismissed, dismiss] = useState(() => readStored(key) === 'true');
  if (dismissed || pathname === '/settings' || pathname === '/login') return null;
  return <Banner onClose={() => dismiss(true)} onHide={() => {
    writeStored(key, 'true');
    dismiss(true);
  }} />;
}

function Banner({ onClose, onHide }: { onClose: () => void; onHide: () => void }) {
  const { t } = useTranslation();
  const { keys } = usePasskeys(true);
  if (keys?.length !== 0) return null;
  return <aside className="passkey-banner">
    <strong>{t('passkeys.reminder')}</strong>
    <Link className="ui-primary-button" to="/settings#security" onClick={onClose}>{t('passkeys.add')}</Link>
    <button onClick={onHide}>{t('passkeys.hide')}</button>
    <button onClick={onClose} aria-label={t('passkeys.close')}><CrossIcon size={20} strokeWidth={2.3} /></button>
  </aside>;
}
