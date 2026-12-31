import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { feedDisplayTitle } from '../presentation/feedLabels';
import { RECOMMENDATION_CATEGORIES, type FeedRecommendationScore } from '../../../shared/recommendationScoring';
import type { RecommendationCategory } from '../../../shared/recommendationEvents';
import type { Feed } from '../types';
import { useFeedRecommendationScores } from '../hooks/useFeedRecommendationScores';
import { FeedSearch } from './FeedSearch';
import { feedScorePercentages } from './feedScorePercentages';
import { FeedScoreBar } from './FeedScoreBar';
import { getFeedIcon } from './feedIcons';
import { RefreshIcon } from './Icons';
import { StateMessage } from './StateMessage';

import '../../styles/feed-card.css';
import '../../styles/feed-scores.css';

export function FeedScores({ feeds }: { feeds: Feed[] }) {
  const { t, i18n } = useTranslation();
  const noteId = useId();
  const [sort, setSort] = useState<ScoreSort>('samples');
  const searchInput = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const { result, error, isLoading, retry } = useFeedRecommendationScores();
  const scores = result?.feeds ?? [];
  const titles = useMemo(() => new Map(feeds.map((feed) => [feed.id, feed])), [feeds]);
  const search = query.trim().toLowerCase();
  const rows = scores.filter(({ feedId }) => {
    const feed = titles.get(feedId);
    return `${feed?.title ?? ''} ${feedId}`.toLowerCase().includes(search)
      || (feed && feedDisplayTitle(feed, t).toLowerCase().includes(search));
  })
    .sort((a, b) => (sort === 'viewed' ? b.probabilities.delete_after_viewing - a.probabilities.delete_after_viewing : 0)
      || b.itemCount - a.itemCount || a.feedId - b.feedId);

  const total = rows.reduce((sum, score) => sum + score.itemCount, 0);
  const number = new Intl.NumberFormat(i18n.language);
  const counts = RECOMMENDATION_CATEGORIES.map(category => rows.reduce((sum, score) => sum + score.counts[category], 0));
  const summary = feedScorePercentages(counts, i18n.language);
  const feedCount = t('feedScores.feedCount', { count: rows.length, formatted: number.format(rows.length) });
  const refresh = (
    <button className="feed-scores__refresh" type="button" aria-label={t('feedScores.refresh')} title={t('feedScores.refresh')}
      onClick={retry} disabled={isLoading}><RefreshIcon /></button>
  );

  return (
    <section className="feed-scores" aria-label={t('feedScores.tab')}>
      {(isLoading || (!error && !scores.length)) && <header className="feed-scores__header">
        <p className="feed-scores__description">{t('feedScores.description')}</p>
        {refresh}
      </header>}
      {isLoading ? <p role="status" className="feed-scores__state">{t('feedScores.loading')}</p> : error ? (
        <StateMessage kind="error" title={t('feedScores.error')} message={t('app.loadErrorHint')}>
          <button type="button" className="ui-button--secondary" onClick={retry}>{t('live.tryAgain')}</button>
        </StateMessage>
      ) : !scores.length ? (
        <div className="feed-scores__empty">
          <svg aria-hidden="true" width="32" height="32" viewBox="0 0 24 24" fill="none">
            <path d="M4 20h16M6 16v-5m6 5V4m6 12V8" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
          </svg>
          <h2>{t('feedScores.emptyTitle')}</h2>
          <p>{t('feedScores.emptyDescription')}</p>
          <Link className="ui-button--accent" to="/reader?view=review">{t('feedScores.openReader')}</Link>
        </div>
      ) : <>
        <div className="feed-scores__toolbar">
          <FeedSearch inputRef={searchInput} value={query} onChange={setQuery} />
          <ScoreSortMenu value={sort} onChange={setSort} />
          {refresh}
        </div>
        {rows.length > 0 && <div className="feed-scores__summary">
          {RECOMMENDATION_CATEGORIES.map((category, index) => {
            const count = counts[index];
            return <div className="feed-scores__summary-card" data-category={category} key={category}>
              <span className="feed-scores__summary-label">{t(`feedScores.categories.${category}`)}</span>
              <strong>{summary[index]}</strong><span className="feed-scores__summary-count">{t('feedScores.items', { count, formatted: number.format(count) })}</span>
            </div>;
          })}
        </div>}
        {rows.length ? (
          <div className="feed-scores__table">
            <div className="feed-scores__columns" aria-hidden="true"><span>{t('feedScores.source')}</span><span>{t('feedScores.distribution')}</span><span>{t('feedScores.observations')}</span></div>
            <ul className="feed-scores__rows">
              {rows.map((score) => <ScoreRow key={score.feedId} score={score} feed={titles.get(score.feedId)} />)}
            </ul>
          </div>
        ) : (
          <div className="feed-scores__empty feed-scores__no-results">
            <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
              <circle cx="10.5" cy="10.5" r="7.5" />
              <path d="m16 16 4 4" />
            </svg>
            <p role="status">{t('feedScores.noResults')}</p>
            <button type="button" onClick={() => {
              setQuery('');
              searchInput.current?.focus();
            }}>{t('feedScores.resetSearch')}</button>
          </div>
        )}
        {rows.length > 0 && <div className="feed-scores__coverage">
          <p role="status">{search ? feedCount : t('feedScores.coverage', {
            feeds: feedCount,
            items: t('feedScores.items', { count: total, formatted: number.format(total) }),
          })}</p>
          <button type="button" className="feed-scores__info" aria-label={t('feedScores.viewInfo')} popoverTarget={noteId}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 11v5m0-9v.25" />
            </svg>
          </button>
          <div id={noteId} popover="auto" className="feed-scores__note">{t('feedScores.note')}</div>
        </div>}
      </>}
    </section>
  );
}

const sortOptions = [
  { value: 'samples', label: 'feedScores.sortSamples' },
  { value: 'viewed', label: 'feedScores.sortViewed' },
] as const;
type ScoreSort = typeof sortOptions[number]['value'];

function ScoreSortMenu({ value, onChange }: { value: ScoreSort; onChange: (value: ScoreSort) => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const selected = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    selected.current?.focus();
    function dismiss(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  return (
    <div className="feed-scores__sort" ref={root}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
      onKeyDown={event => {
        if (event.key === 'Escape' && open) {
          event.preventDefault();
          close();
        }
      }}>
      <button type="button" className="feed-scores__sort-trigger" ref={trigger}
        aria-label={t('feedScores.sort')} title={t('feedScores.sort')} aria-haspopup="menu" aria-expanded={open}
        onClick={() => setOpen(!open)}>
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none">
          <path d="M4 5h11M4 10h8M4 15h5M18 5v15m-4-4 4 4 4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div className="feed-scores__sort-menu" role="menu" aria-label={t('feedScores.sort')}
          onKeyDown={event => {
            const items = Array.from(event.currentTarget.querySelectorAll('button'));
            const index = items.indexOf(document.activeElement as HTMLButtonElement);
            let next;
            switch (event.key) {
              case 'ArrowDown': next = (index + 1) % items.length; break;
              case 'ArrowUp': next = (index + items.length - 1) % items.length; break;
              case 'Tab':
                if (event.shiftKey) {
                  event.preventDefault();
                  close();
                }
                return;
              case 'Home': next = 0; break;
              case 'End': next = items.length - 1; break;
              default: return;
            }
            event.preventDefault();
            items[next].focus();
          }}>
          {sortOptions.map(option => (
            <button type="button" key={option.value} role="menuitemradio" aria-checked={value === option.value}
              tabIndex={-1} ref={value === option.value ? selected : null}
              onClick={() => { onChange(option.value); close(); }}>
              {t(option.label)}
              {value === option.value && (
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none">
                  <path d="m4 12 5 5L20 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function ScoreRow({ score, feed }: { score: FeedRecommendationScore; feed?: Feed }) {
  const { t, i18n } = useTranslation();
  const title = (feed && feedDisplayTitle(feed, t)) || t('feedScores.unknownFeed', { id: score.feedId });
  const percentages = feedScorePercentages(RECOMMENDATION_CATEGORIES.map(category => score.counts[category]), i18n.language);
  const icon = feed ? getFeedIcon(feed) : null;
  return <li className="feed-scores__row">
    <div className="feed-scores__source">
      <span className="feed__type-logo" aria-hidden="true">
        <svg viewBox="0 0 48 48" fill="currentColor">
          {icon ? <path d={icon.path} /> : <text x="24" y="38" textAnchor="middle" fontSize="40">#</text>}
        </svg>
      </span>
      <Link className="feed__title" to={`/feed/${score.feedId}`} title={title}>{title}</Link>
      <span className="sr-only">{score.category ? t(`feedScores.categories.${score.category}`) : t('feedScores.mixed')}</span>
    </div>
    <div className="feed-scores__distribution">
      <FeedScoreBar score={score} title={title} percentages={percentages} large />
      <div className="feed-scores__percentages" aria-hidden="true">{RECOMMENDATION_CATEGORIES.map((category, index) => <span key={category}><CategoryDot category={category} />{percentages[index]}</span>)}</div>
    </div>
    <div className="feed-scores__sample">{t('feedScores.items', { count: score.itemCount, formatted: new Intl.NumberFormat(i18n.language).format(score.itemCount) })}</div>
  </li>;
}

function CategoryDot({ category }: { category: RecommendationCategory }) {
  return <span className="feed-scores__dot" data-category={category} aria-hidden="true" />;
}
