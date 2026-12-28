import { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import '../../styles/type-picker.css';
import { getFeedTypeIcon } from './feedIcons';
import type { FeedTypeOption } from '../../../shared/feedTypes';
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
  const { t } = useTranslation();
  const trigger = useRef<HTMLButtonElement>(null);
  const automatic: PickerOption = {
    value: '', label: t('creator.automaticType'), display: byLink ? 'automatic' : 'initials',
  };
  const options = [
    automatic,
    ...FEED_CREATION_TYPE_OPTIONS,
    { value: INSTAGRAM_BOTH, label: t('creator.instagramBoth'), display: 'icon' } satisfies PickerOption,
  ];
  const [isOpen, setIsOpen] = useState(false);
  const checkedOption = useRef<HTMLLabelElement>(null);
  useLayoutEffect(() => {
    if (byLink && isOpen) checkedOption.current?.scrollIntoView?.({ block: 'nearest' });
  }, [byLink, isOpen]);

  const selectedOption = options.find((option) => option.value === value) ?? automatic;

  function closePicker() {
    if (byLink) trigger.current?.focus();
    setIsOpen(false);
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
        onClick={() => setIsOpen((current) => !current)}
      >
        <FeedTypeMark option={selectedOption} selected />
        <span id="type-picker-selected" className="type-picker__selected">{selectedOption.label}</span>
        <span className="type-picker__chevron" aria-hidden="true">⌄</span>
      </button>

      {isOpen ? (
        <div
          className="type-picker__panel"
          role="radiogroup"
          aria-labelledby="type-label"
          aria-describedby={invalid ? errorId : undefined}
          aria-invalid={invalid ? 'true' : undefined}
        >
          {options.map((option) => (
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
                onChange={(event) => {
                  onChange(event.target.value);
                  closePicker();
                }}
              />
              <FeedTypeMark option={option} />
              <span className="type-picker__label">{option.label}</span>
            </label>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function FeedTypeMark({ option, selected = false }: { option: PickerOption; selected?: boolean }) {
  const className = `type-picker__mark${selected ? ' type-picker__mark--selected' : ''}`;

  return (
    <span className={className} aria-hidden="true">
      {option.display === 'automatic' ? (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
          strokeLinecap="round" strokeLinejoin="round">
          <circle cx="10" cy="10" r="7" />
          <path d="m15 15 6 6M10 6l1 3 3 1-3 1-1 3-1-3-3-1 3-1Z" />
        </svg>
      ) : option.display === 'icon' ? (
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
