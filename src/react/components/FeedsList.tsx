import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { feedDisplayTitle, feedTypeLabel } from '../presentation/feedLabels';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { countPlatforms, feedPlatform, filterFeeds } from '../features/feeds/feedsListViewModel';
import type { Feed } from '../types';
import { FeedSearch } from './FeedSearch';
import { FeedCard } from './FeedCard';
import { StateMessage } from './StateMessage';

const SEARCH_DEBOUNCE_MS = 80;

export type FeedsListModel = {
  feeds: Feed[];
  errorMessage: string;
  isLoading: boolean;
  retry: () => void;
};

export function FeedsList({ model }: { model: FeedsListModel }) {
  const { t } = useTranslation();
  const { feeds, errorMessage, isLoading, retry } = model;
  const [search, setSearch] = useState('');
  const [platform, setPlatform] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const filters = useRef<HTMLDivElement>(null);
  const query = useDebouncedValue(search.trim(), SEARCH_DEBOUNCE_MS);
  const platforms = useMemo(() => countPlatforms(feeds), [feeds]);
  const results = useMemo(() => {
    const matches = filterFeeds(feeds, query.toLowerCase(), feed => feedDisplayTitle(feed, t));
    return platform === null ? matches : matches.filter(feed => feedPlatform(feed) === platform);
  }, [feeds, platform, query, t]);
  const loaded = !isLoading && !errorMessage;
  const hasFeeds = loaded && feeds.length > 0;

  return (
    <section className="feeds-page feeds-page--list" aria-label={t('pages.feedSources')}>
      <header className="feeds-header">
        {hasFeeds && (
          <FeedSearch inputRef={input} value={search} onChange={setSearch} />
        )}
        <Link className="ui-primary-button" to="/create" aria-label={t('feed.add')} title={t('feed.add')}>
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12h14M12 5v14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </Link>
      </header>
      {hasFeeds && (
        <div
          ref={filters}
          className="feed-filters"
          role="group"
          aria-label={t('feed.platforms')}
          onFocus={({ target }) => {
            // Browsers leave a partly visible button cut off, and its focus ring with it.
            if (target.matches(':focus-visible')) target.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
          }}
        >
          <button type="button" aria-pressed={platform === null} onClick={() => setPlatform(null)}>
            {t('feed.all')} <span>{feeds.length}</span>
          </button>
          {platforms.map(([name, count]) => (
            <button key={name} type="button" aria-pressed={platform === name} onClick={() => setPlatform(name)}>
              {feedTypeLabel(name, t)} <span>{count}</span>
            </button>
          ))}
        </div>
      )}
      <p className="sr-only" role="status" aria-atomic="true">
        {isLoading ? t('feed.loadingPeriod') : loaded && getResultsAnnouncement(results.length, query, t)}
      </p>
      {isLoading ? (
        <div className="feed-rows" aria-label={t('feed.loading')} role="group">
          {[1, 2, 3].map(item => (
            <div key={item} className="feed-skeleton" aria-hidden="true">
              <span /><span />
            </div>
          ))}
        </div>
      ) : errorMessage ? (
        <StateMessage kind="error" title={t('feed.errorTitle')} message={errorMessage}>
          <button type="button" className="ui-button--secondary" onClick={retry}>{t('live.tryAgain')}</button>
        </StateMessage>
      ) : results.length ? (
        <ul className="feed-rows">
          {results.map(feed => <li key={feed.id}><FeedCard feed={feed} /></li>)}
        </ul>
      ) : feeds.length ? (
        <StateMessage kind="search" title={t('feed.noMatching')} message={t('feed.noMatchHint')}>
          <button type="button" className="ui-button--secondary" onClick={() => {
            setPlatform(null);
            if (filters.current) filters.current.scrollLeft = 0;
            setSearch('');
            input.current?.focus();
          }}>{t('feed.reset')}</button>
        </StateMessage>
      ) : (
        <StateMessage kind="empty" title={t('feed.noFeeds')} message={t('feed.emptyHint')} icon={(
          <>
            <path d="M5 11a8 8 0 0 1 8 8M5 4a15 15 0 0 1 15 15" />
            <circle cx="6" cy="18" r="1.25" fill="currentColor" />
          </>
        )}>
          <Link className="ui-primary-button" to="/create">{t('feed.add')}</Link>
        </StateMessage>
      )}
    </section>
  );
}

function getResultsAnnouncement(count: number, query: string, t: (key: string, options?: Record<string, unknown>) => string): string {
  if (!query) return t('feed.showing', { count });
  if (count === 0) return t('feed.noResults', { query });
  return t('feed.found', { count, query });
}
