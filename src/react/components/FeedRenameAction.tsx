import { useContext, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { getRenamedInstagramProfile } from '../domain/renamedInstagramProfile';
import { getFeedRenameErrorMessage } from '../presentation/feedRenameErrorMessage';
import type { FeedItem } from '../types';
import { FeedRenameContext } from './feedRenameContext';

export function FeedRenameAction({ item }: { item: FeedItem }) {
  const { t } = useTranslation();
  const renameFeed = useContext(FeedRenameContext);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const profile = getRenamedInstagramProfile(item.link);

  if (!profile) return <p className="reader-card__rename-error">{t('feedRename.invalidLink')}</p>;
  const { name, url } = profile;

  async function rename() {
    if (!renameFeed) return;
    setIsSaving(true);
    setError('');
    try {
      await renameFeed(item, url);
    } catch (cause) {
      setError(getFeedRenameErrorMessage(cause, name, t));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="reader-card__rename">
      {error ? <p className="reader-card__rename-error" role="alert">{error}</p> : null}
      <div className="reader-card__rename-actions">
        {renameFeed ? (
          <button type="button" className="ui-primary-button" disabled={isSaving} onClick={() => void rename()}>
            {t(isSaving ? 'feedRename.saving' : 'feedRename.action', { name })}
          </button>
        ) : null}
        <a className="reader-card__link" href={url} target="_blank" rel="noreferrer">{t('feedRename.openProfile')}</a>
      </div>
    </div>
  );
}
