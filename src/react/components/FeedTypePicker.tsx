import { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { feedTypeLabel } from '../presentation/feedLabels';
import '../../styles/type-picker.css';
import { getFeedTypeIcon } from './feedIcons';
import { getFeedTypeLabel, type FeedTypeOption } from '../../../shared/feedTypes';
import { FEED_CREATION_TYPE_OPTIONS, INSTAGRAM_BOTH } from '../domain/feedCreator';

type PickerOption = Pick<FeedTypeOption, 'value' | 'label' | 'display'>
  | { value: ''; label: string; display: 'automatic' };

interface FeedTypePickerProps {
  byLink: boolean;
  value: string;
  invalid: boolean;
  disabled: boolean;
  errorId: string;
  onChange: (value: string) => void;
}

export function FeedTypePicker({ byLink, value, invalid, disabled, errorId, onChange }: FeedTypePickerProps) {
  const { t, i18n } = useTranslation();
  const trigger = useRef<HTMLButtonElement>(null);
  const automatic: PickerOption = {
    value: '', label: t('creator.automaticType'), display: byLink ? 'automatic' : 'initials',
  };
  const platforms = [
    ...FEED_CREATION_TYPE_OPTIONS.map(option => ({ ...option, label: feedTypeLabel(option.label, t) })),
    { value: INSTAGRAM_BOTH, label: t('creator.instagramBoth'), display: 'icon' } satisfies PickerOption,
  ];
  const [query, setQuery] = useState('');
  const locale = i18n.resolvedLanguage;
  const filter = query.trim().toLocaleLowerCase(locale);
  const matches = byLink ? platforms
    .filter(({ label, value }) => label.toLocaleLowerCase(locale).includes(filter)
      || (value !== INSTAGRAM_BOTH && getFeedTypeLabel(value).toLocaleLowerCase(locale).includes(filter)))
    .sort((a, b) => a.label.localeCompare(b.label, locale)) : platforms;
  const results = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const checkedOption = useRef<HTMLLabelElement>(null);
  useLayoutEffect(() => {
    if (!byLink || !isOpen) return;
    results.current?.scrollIntoView?.({ block: 'nearest' });
    checkedOption.current?.scrollIntoView?.({ block: 'nearest' });
  }, [byLink, isOpen]);

  const selectedOption = platforms.find((option) => option.value === value) ?? automatic;

  function closePicker() {
    if (byLink) trigger.current?.focus();
    setQuery('');
    setIsOpen(false);
  }

  function select(option: PickerOption) {
    onChange(option.value);
    closePicker();
  }

  function renderOption(option: PickerOption) {
    return (
      <label
        key={option.value}
        ref={value === option.value ? checkedOption : undefined}
        className="type-picker__option"
        htmlFor={typeOptionId(option.value)}
      >
        <input
          id={typeOptionId(option.value)}
          className="type-picker__input"
          type="radio"
          name="type"
          value={option.value}
          checked={value === option.value}
          disabled={disabled}
          onKeyDown={(event) => {
            if (byLink && event.key === 'Enter') {
              event.preventDefault();
              select(option);
            }
          }}
          onChange={() => select(option)}
        />
        <FeedTypeMark option={option} byLink={byLink} />
        <span className="type-picker__label">{option.label}</span>
      </label>
    );
  }

  return (
    <div className="type-picker" onKeyDown={(event) => event.key === 'Escape' && closePicker()}>
      <button
        ref={trigger}
        className="type-picker__trigger"
        type="button"
        aria-labelledby="type-label type-picker-selected"
        aria-describedby={invalid ? errorId : undefined}
        aria-expanded={isOpen}
        aria-invalid={invalid ? 'true' : undefined}
        disabled={disabled}
        onClick={() => isOpen ? closePicker() : setIsOpen(true)}
      >
        <FeedTypeMark option={selectedOption} byLink={byLink} selected />
        <span id="type-picker-selected" className="type-picker__selected">{selectedOption.label}</span>
        <span className="type-picker__chevron" aria-hidden="true">⌄</span>
      </button>

      {isOpen && byLink && (
        <input
          className="type-picker__search"
          type="search"
          aria-label={t('creator.searchPlatforms')}
          placeholder={t('creator.searchPlatforms')}
          disabled={disabled}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            if (results.current) results.current.scrollTop = 0;
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === 'Enter') {
              event.preventDefault();
              if (filter && matches.length) select(matches[0]);
            } else if (event.key === 'ArrowDown') {
              event.preventDefault();
              results.current?.querySelector<HTMLInputElement>('input')?.focus();
            }
          }}
        />
      )}
      {isOpen ? (
        <div
          className="type-picker__panel"
          role="radiogroup"
          aria-labelledby="type-label"
          aria-describedby={invalid ? errorId : undefined}
          aria-invalid={invalid ? 'true' : undefined}
        >
          {byLink ? (
            <>
              {renderOption(automatic)}
              <div className="type-picker__results" ref={results}>
                {matches.map(renderOption)}
                <div role="status">{!matches.length && t('creator.noPlatforms')}</div>
              </div>
            </>
          ) : [automatic, ...platforms].map(renderOption)}
        </div>
      ) : null}
    </div>
  );
}

function FeedTypeMark({ option, byLink, selected = false }: { option: PickerOption; byLink: boolean; selected?: boolean }) {
  const className = `type-picker__mark${selected ? ' type-picker__mark--selected' : ''}`;

  return (
    <span className={className} aria-hidden="true">
      {option.display === 'automatic' ? (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
          strokeLinecap="round" strokeLinejoin="round">
          <circle cx="10" cy="10" r="7" />
          <path d="m15 15 6 6M10 6l1 3 3 1-3 1-1 3-1-3-3-1 3-1Z" />
        </svg>
      ) : byLink && platformPaths[option.value] ? (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
          strokeLinecap="round" strokeLinejoin="round">
          <path d={platformPaths[option.value]} />
        </svg>
      ) : byLink || option.display === 'icon' ? (
        <svg viewBox="0 0 48 48" focusable="false">
          <path d={getFeedTypeIcon(option.value === INSTAGRAM_BOTH ? 'inst' : option.value).path} fill="currentColor" />
        </svg>
      ) : (
        <span className="type-picker__initials">{getTypeInitials(option.label)}</span>
      )}
    </span>
  );
}

function typeOptionId(value: string) {
  return `type-${value.replace(/[^a-z0-9]+/gi, '-')}`;
}

function getTypeInitials(label: string) {
  const words = label.replace(/\./g, ' ').split(/\s+/).filter(Boolean);
  if (words.length > 1) {
    return words.map((word) => word[0]).join('').slice(0, 2).toUpperCase();
  }
  return label.slice(0, 2).toUpperCase();
}

const video = 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM10 9l5 3-5 3Z';
const book = 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14';
const gamepad = 'M7 6h10q3 0 4 5l1 6q-1 5-6-1H8q-5 6-6 1l1-6q1-5 4-5Zm0 3v4m-2-2h4m6 1h.1m2.9-2h.1';
const platformPaths: Record<string, string> = {
  kinogo: video,
  twitch: 'M3 3h18v12l-5 5h-5l-4 3v-3H3Zm7 5v5m5-5v5',
  kick: 'M4 3h6v5h2V5h3V3h6v6h-3v2h-2v2h2v2h3v6h-6v-2h-3v-3h-2v5H4Z',
  yummyanime: video,
  shiki: book,
  'shiki:ongoing': video,
  'ranobe.me': book,
  mangalib: book,
  spoti: 'M9 17V5l12-2v12M9 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm12-2a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  'spoti:playlist': 'M3 5h10M3 10h10M3 15h5m9 2V7l4-1m-4 11a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  rezka: video,
  'rezka:collection': 'M3 7h18v14H3ZM6 3h12m-8 8 5 3-5 3Z',
  onefootball: 'M7 3h10v7a5 5 0 0 1-10 0ZM7 5H2q0 7 5 7m10-7h5q0 7-5 7m-5 3v6m-4 0h8',
  rtl: video,
  matreshka: video,
  anilibria: video,
  pornhub: video,
  porno365: video,
  hltv: gamepad,
  liquidpedia: gamepad,
  sasflix: video,
};
