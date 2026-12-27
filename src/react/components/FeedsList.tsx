import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { countPlatforms, feedPlatform, filterFeeds } from '../features/feeds/feedsListViewModel';
import type { Feed } from '../types';
import { FeedCard } from './FeedCard';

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
    const matches = filterFeeds(feeds, query.toLowerCase());
    return platform === null ? matches : matches.filter(feed => feedPlatform(feed) === platform);
  }, [feeds, platform, query]);
  const loaded = !isLoading && !errorMessage;

  function clearSearch() {
    setSearch('');
    input.current?.focus();
  }

  return (
    <section className="feeds-page feeds-page--list" aria-labelledby="feeds-page-title">
      <header className="feeds-header">
        <div>
          <h1 id="feeds-page-title">{t('pages.feedSources')}</h1>
          {loaded && <small>{t('feed.total', { count: feeds.length })}</small>}
        </div>
        <Link className="ui-primary-button" to="/create">
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12h14M12 5v14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          {t('feed.add')}
        </Link>
      </header>
      {loaded && feeds.length > 0 && (
        <>
          <div className="feed-search">
            <svg className="feed-search__icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path d="m20 20-4.3-4.3m2.3-5.2a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z" />
            </svg>
            <input
              ref={input}
              className="feed-search__input"
              type="search"
              placeholder={t('feed.search')}
              aria-label={t('feed.search')}
              value={search}
              onChange={event => setSearch(event.target.value)}
            />
            {search && (
              <button type="button" aria-label={t('feed.clear')} onClick={clearSearch}>
                <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m6 6 12 12M6 18 18 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </button>
            )}
          </div>
          <div ref={filters} className="feed-filters" role="group" aria-label={t('feed.platforms')}>
            <button type="button" aria-pressed={platform === null} onClick={() => setPlatform(null)}>
              {t('feed.all')} <span>{feeds.length}</span>
            </button>
            {platforms.map(([name, count]) => (
              <button key={name} type="button" aria-pressed={platform === name} onClick={() => setPlatform(name)}>
                {name} <span>{count}</span>
              </button>
            ))}
          </div>
        </>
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
        <div className="feeds-empty">
          <span role="alert">{errorMessage}</span>
          <button type="button" className="ui-button--secondary" onClick={retry}>{t('live.tryAgain')}</button>
        </div>
      ) : results.length ? (
        <ul className="feed-rows">
          {results.map(feed => <li key={feed.id}><FeedCard feed={feed} /></li>)}
        </ul>
      ) : feeds.length ? (
        <div className="feeds-empty">
          <strong>{t('feed.noMatching')}</strong>
          <span>{t('feed.noMatchHint')}</span>
          <button type="button" className="ui-button--secondary" onClick={() => {
            setPlatform(null);
            if (filters.current) filters.current.scrollLeft = 0;
            clearSearch();
          }}>{t('feed.reset')}</button>
        </div>
      ) : (
        <div className="feeds-empty">
          <strong>{t('feed.noFeeds')}</strong>
          <span>{t('feed.emptyHint')}</span>
        </div>
      )}
    </section>
  );
}

function getResultsAnnouncement(count: number, query: string, t: (key: string, options?: Record<string, unknown>) => string): string {
  if (!query) return t('feed.showing', { count });
  if (count === 0) return t('feed.noResults', { query });
  return t('feed.found', { count, query });
}
