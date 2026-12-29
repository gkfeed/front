import { useRef, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';

import '../../styles/feeds.css';

export function FeedSearch({ value, onChange, inputRef }: {
  value: string;
  onChange: (value: string) => void;
  inputRef?: RefObject<HTMLInputElement | null>;
}) {
  const { t } = useTranslation();
  const localInput = useRef<HTMLInputElement>(null);
  const input = inputRef ?? localInput;

  function clearSearch() {
    onChange('');
    input.current?.focus();
  }

  return (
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
        value={value}
        onChange={event => onChange(event.target.value)}
      />
      {value && (
        <button type="button" aria-label={t('feed.clear')} onClick={clearSearch}>
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path d="m6 6 12 12M6 18 18 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      )}
    </div>
  );
}
