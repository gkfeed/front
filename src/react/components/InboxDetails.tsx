import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { useAuth } from '../state/useAuth';

/** Senders address an Inbox by user ID, so its owner needs to know theirs. */
export function InboxDetails() {
  const { t } = useTranslation();
  const { user } = useAuth();

  return (
    <div className="inbox-details">
      {user ? <p className="inbox-details__id">{t('inbox.yourId')} <strong>{user.id}</strong></p> : null}
      <p>{t('inbox.yourIdHint')}</p>
      <Link className="ui-button--secondary" to="/reader">{t('inbox.openReader')}</Link>
    </div>
  );
}
