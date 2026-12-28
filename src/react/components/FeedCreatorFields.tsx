import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { FeedCreatorFieldConfig } from '../domain/feedCreator';
import type { FeedInput } from '../types';
import { FeedTypePicker } from './FeedTypePicker';

const urlErrors = new Map([
  ['boosty', 'creator.validBoostyUrl'],
  ['rutube', 'creator.validRutubeChannelUrl'],
]);

export function FeedCreatorFields({
  byLink,
  manualTypeRequired,
  fields,
  feed,
  submitted,
  isSaving,
  isFeedFieldValid,
  updateFeed,
}: {
  byLink: boolean;
  manualTypeRequired: boolean;
  fields: readonly FeedCreatorFieldConfig[];
  feed: FeedInput;
  submitted: boolean;
  isSaving: boolean;
  isFeedFieldValid: (field: keyof FeedInput) => boolean;
  updateFeed: (field: keyof FeedInput, value: string) => void;
}) {
  const { t } = useTranslation();
  const settings = useRef<HTMLDetailsElement>(null);
  const optional = fields.filter(({ id }) => id !== 'url');
  const revealSettings = manualTypeRequired || (submitted && optional.some(({ id }) => !isFeedFieldValid(id)));
  useEffect(() => {
    if (revealSettings && settings.current) settings.current.open = true;
  }, [revealSettings]);

  function renderField(field: FeedCreatorFieldConfig) {
    const link = byLink && field.id === 'url';
    return (
      <FeedCreatorField
        {...field}
        key={field.id}
        labelKey={link ? 'creator.link' : field.labelKey}
        byLink={byLink}
        errorKey={field.id === 'url' ? urlErrors.get(feed.type) ?? field.errorKey : field.errorKey}
        value={feed[field.id]}
        invalid={submitted && !isFeedFieldValid(field.id)}
        disabled={isSaving}
        onChange={(value) => updateFeed(field.id, value)}
      />
    );
  }

  return (
    <div className="creator__fields">
      {byLink ? (
        <>
          {fields.filter(({ id }) => id === 'url').map(renderField)}
          <details ref={settings} className="creator__settings">
            <summary>
              {t('creator.settings')}
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </summary>
            <div className="creator__fields">{optional.map(renderField)}</div>
          </details>
        </>
      ) : fields.map(renderField)}
    </div>
  );
}

function FeedCreatorField({
  id,
  byLink,
  labelKey,
  type,
  value,
  placeholderKey,
  errorKey,
  readOnly,
  invalid,
  disabled,
  onChange,
}: FeedCreatorFieldConfig & {
  byLink: boolean;
  value: string;
  invalid: boolean;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  const canPaste = byLink && id === 'url' && !readOnly;
  const errorId = `${id}-error`;
  const label = t(labelKey);
  const input = useRef<HTMLInputElement>(null);
  const [pasteFailed, setPasteFailed] = useState(false);

  async function pasteLink() {
    const target = input.current;
    if (!target) return;
    let text = '';
    try {
      text = (await navigator.clipboard.readText()).trim();
    } catch {
      // Permission denied or clipboard unavailable. Keep the current draft.
    }
    if (!target.isConnected || target.disabled || target.readOnly || target.value !== value) return;
    if (text) onChange(text);
    setPasteFailed(!text);
    target.focus();
  }

  return (
    <div className={`field field--${id}${invalid ? ' field--invalid' : ''}`}>
      {id === 'type' ? (
        <>
          <span id="type-label" className="field__label">{label}</span>
          <FeedTypePicker
            byLink={byLink}
            value={value}
            disabled={disabled}
            invalid={invalid}
            errorId={errorId}
            onChange={onChange}
          />
        </>
      ) : (
        <>
          <label className="field__label" htmlFor={id}>{label}</label>
          <div className="field__control">
            <input
              ref={input}
              type={type}
              id={id}
              name={id}
              value={value}
              onChange={(event) => {
                setPasteFailed(false);
                onChange(event.target.value);
              }}
              autoComplete={id === 'url' ? 'url' : 'off'}
              placeholder={placeholderKey ? t(placeholderKey) : undefined}
              aria-describedby={invalid ? errorId : undefined}
              aria-invalid={invalid ? 'true' : undefined}
              disabled={disabled}
              readOnly={readOnly}
              required={id === 'url'}
            />
            {canPaste && (
              <button type="button" className="creator__paste" disabled={disabled}
                aria-label={t('creator.paste')} title={t('creator.paste')} onClick={pasteLink}>
                <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24"
                  fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="8" y="2" width="8" height="5" rx="2" />
                  <path d="M8 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2M9 12h6m-6 4h4" />
                </svg>
              </button>
            )}
          </div>
          {canPaste && pasteFailed && <p className="field__hint" role="status">{t('creator.pasteFailed')}</p>}
        </>
      )}
      {invalid ? <p id={errorId} className="field__error" role="alert">{t(errorKey)}</p> : null}
    </div>
  );
}
