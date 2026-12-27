import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import '../../styles/feed-card.css';
import { STEAM_WISHLIST_FEED } from '../../../shared/feedTypes';
import { isInboxFeed } from '../domain/inbox';
import type { Feed } from '../types';
import { getFeedIcon } from './feedIcons';

function FeedContent({ feed }: { feed: Feed }) {
  const { t } = useTranslation();
  const feedIcon = getFeedIcon(feed);
  const displayUrl = isInboxFeed(feed) ? t('inbox.description') : feed.type === STEAM_WISHLIST_FEED.type ? feed.url.split('?')[0] : feed.url;
  return (
    <>
      <span
        className="feed__type-logo"
        role="img"
        aria-label={t('feed.typeIcon', { type: feedIcon.label.replace(/ feed type$/, '') })}
      >
        <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">
          <path d={feedIcon.path} fill="currentColor" />
        </svg>
      </span>
      <span className="feed__topline">
        <strong className="feed__title">{feed.title}</strong>
        <span className="feed__meta"><span className="feed__id">#{feed.id}</span></span>
      </span>
      <span className="feed__url">{displayUrl}</span>
    </>
  );
}

export const FeedCard = memo(function FeedCard({ feed, asLink = true }: { feed: Feed; asLink?: boolean }) {
  const { t } = useTranslation();

  return asLink ? (
    <Link className="feed" to={`/feed/${feed.id}`} aria-label={t('feed.open', { title: feed.title })}>
      <FeedContent feed={feed} />
      <svg className="feed__chevron" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
        <path d="m9 6 6 6-6 6" />
      </svg>
    </Link>
  ) : (
    <article className="feed">
      <FeedContent feed={feed} />
      <span className="feed__action">
        <span className="feed__action-copy">{t('feed.details')}</span>
        <span className="feed__action-hint">{t('feed.sourceRecord')}</span>
      </span>
    </article>
  );
});
