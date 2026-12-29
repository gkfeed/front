import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { feedDisplayTitle, feedTypeLabel } from '../presentation/feedLabels';
import '../../styles/feed-card.css';
import { getFeedTypeLabel, STEAM_WISHLIST_FEED } from '../../../shared/feedTypes';
import { feedSourceLabel } from '../domain/feedSourceLabel';
import { isInboxFeed } from '../domain/inbox';
import type { Feed } from '../types';
import { getFeedIcon } from './feedIcons';

function FeedContent({ feed, asLink }: { feed: Feed; asLink: boolean }) {
  const { t, i18n } = useTranslation();
  const feedIcon = getFeedIcon(feed);
  const iconLabel = feedIcon.label.replace(/ feed type$/, '');
  const typeLabel = getFeedTypeLabel(feed.type);
  const label = i18n.resolvedLanguage === 'ru' && typeLabel !== feed.type ? typeLabel : iconLabel;
  const address = feed.type === STEAM_WISHLIST_FEED.type ? feed.url.split('?')[0] : feed.url;
  const inbox = isInboxFeed(feed);
  const compact = asLink && !inbox;
  const displayUrl = inbox ? t('inbox.description') : compact ? feedSourceLabel(address) : address;
  return (
    <>
      <span
        className="feed__type-logo"
        role="img"
        aria-label={t('feed.typeIcon', { type: feedTypeLabel(label, t) })}
      >
        <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">
          <path d={feedIcon.path} fill="currentColor" />
        </svg>
      </span>
      <span className="feed__topline">
        <strong className="feed__title">{feedDisplayTitle(feed, t)}</strong>
        {!asLink && <span className="feed__meta"><span className="feed__id">#{feed.id}</span></span>}
      </span>
      <span className={compact ? 'feed__url feed__url--compact' : 'feed__url'}>{displayUrl}</span>
    </>
  );
}

export const FeedCard = memo(function FeedCard({ feed, asLink = true }: { feed: Feed; asLink?: boolean }) {
  const { t } = useTranslation();

  return asLink ? (
    <Link className="feed" to={`/feed/${feed.id}`} aria-label={t('feed.open', { title: feedDisplayTitle(feed, t) })}>
      <FeedContent feed={feed} asLink />
      <svg className="feed__chevron" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
        <path d="m9 6 6 6-6 6" />
      </svg>
    </Link>
  ) : (
    <article className="feed">
      <FeedContent feed={feed} asLink={false} />
    </article>
  );
});
