import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { feedDisplayTitle, feedTypeLabel } from '../presentation/feedLabels';
import { getFeedTypeLabel, STEAM_WISHLIST_FEED } from '../../../shared/feedTypes';
import { parseUrl } from '../domain/feedItemUrls';
import { feedSourceLabel } from '../domain/feedSourceLabel';
import { isInboxFeed } from '../domain/inbox';
import type { Feed } from '../types';
import { getFeedIcon } from './feedIcons';
import { InboxDetails } from './InboxDetails';

function sourceAddress(feed: Feed) {
  const steam = feed.type.trim().toLowerCase() === STEAM_WISHLIST_FEED.type;
  const address = steam ? feed.url.split(/[?#]/)[0] : feed.url.trim();
  const url = parseUrl(address);
  if (!url || !/^https?:\/\//i.test(address) || url.username || url.password) return null;
  const sensitive = /^(?:(?:access[_-]?|refresh[_-]?)?token|secret|password|api[_-]?key|authorization)$/i;
  if ([...url.searchParams.keys()].some(key => sensitive.test(key))) return null;
  return address;
}

export function FeedDetails({ feed }: { feed: Feed }) {
  const { t } = useTranslation();
  const icon = getFeedIcon(feed);
  const inbox = isInboxFeed(feed);
  const address = inbox ? null : sourceAddress(feed);
  const label = address ? feedSourceLabel(address) : '';
  const handle = label.startsWith('@') ? label.split('/')[0] : null;
  const provider = feed.type === 'rss' ? 'RSS' : feedTypeLabel(getFeedTypeLabel(feed.type), t);

  return (
    <article className="feed-details__card">
      <header>
        <svg width="50" height="50" viewBox="0 0 48 48" aria-hidden="true">
          <path d={icon.path} fill="currentColor" />
        </svg>
        <div>
          <h1>{feedDisplayTitle(feed, t)}</h1>
          <small>{[!inbox && provider, handle, `ID ${feed.id}`].filter(Boolean).join(' · ')}</small>
        </div>
      </header>
      <div className="feed-details__source">
        {inbox ? (
          <>
            <p>{t('inbox.description')}</p>
            <InboxDetails />
          </>
        ) : (
          <>
            <small>{t('feedDetails.address')}</small>
            {address ? <SourceActions address={address} /> : t('feedDetails.unavailable')}
          </>
        )}
      </div>
    </article>
  );
}

function SourceActions({ address }: { address: string }) {
  const { t } = useTranslation();
  const [status, setStatus] = useState<'idle' | 'copied' | 'error'>('idle');

  useEffect(() => {
    if (status !== 'copied') return;
    const timer = window.setTimeout(() => setStatus('idle'), 2000);
    return () => window.clearTimeout(timer);
  }, [status]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(address);
      setStatus('copied');
    } catch {
      setStatus('error');
    }
  }

  return (
    <>
      <bdi>{address}</bdi>
      <div className="feed-details__actions">
        <a className="ui-primary-button" href={address} target="_blank" rel="noopener noreferrer">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M14 4h6v6M20 4 10 14M10 5H5v14h14v-5" />
          </svg>
          {t('feedDetails.open')}
        </a>
        <button type="button" className="ui-button--secondary" onClick={copy}>
          {status !== 'copied' && (
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="8" y="8" width="12" height="13" rx="2" />
              <path d="M15 5V3H4v13h1" />
            </svg>
          )}
          <span aria-live="polite">{status === 'copied' ? t('feedDetails.copied') : t('feedDetails.copy')}</span>
        </button>
      </div>
      {status === 'error' && <p className="field__error" role="alert">{t('feedDetails.copyError')}</p>}
    </>
  );
}
