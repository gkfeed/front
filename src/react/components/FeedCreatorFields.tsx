import { Trans, useTranslation } from 'react-i18next';

import { STEAM_WISHLIST_FEED } from '../../../shared/feedTypes';
import type {
  FeedCreatorFieldConfig,
  FeedTypeDetectionStatus,
} from '../domain/feedCreator';
import type { FeedInput } from '../types';
import { FeedTypePicker } from './FeedTypePicker';

const URL_ERROR_KEYS: Partial<Record<string, string>> = {
  soundcloud: 'creator.validSoundCloudUrl',
  [STEAM_WISHLIST_FEED.type]: 'creator.validSteamWishlistUrl',
};

export function FeedCreatorFields({
  fields,
  feed,
  submitted,
  isSaving,
  detectionStatus,
  isFeedFieldValid,
  updateFeed,
}: {
  fields: readonly FeedCreatorFieldConfig[];
  feed: FeedInput;
  submitted: boolean;
  isSaving: boolean;
  detectionStatus: FeedTypeDetectionStatus;
  isFeedFieldValid: (field: keyof FeedInput) => boolean;
  updateFeed: (field: keyof FeedInput, value: string) => void;
}) {
  return (
    <div className="creator__fields">
      {fields.map((field) => (
        <FeedCreatorField
          {...field}
          key={field.id}
          errorKey={(field.id === 'url' && URL_ERROR_KEYS[feed.type]) || field.errorKey}
          value={feed[field.id]}
          showSteamWishlistHint={field.id === 'url' && feed.type === STEAM_WISHLIST_FEED.type}
          invalid={submitted && !isFeedFieldValid(field.id)}
          disabled={isSaving}
          detectionStatus={detectionStatus}
          onChange={(value) => updateFeed(field.id, value)}
        />
      ))}
    </div>
  );
}

function FeedCreatorField({
  id,
  labelKey,
  type,
  value,
  placeholderKey,
  showSteamWishlistHint,
  errorKey,
  invalid,
  disabled,
  detectionStatus,
  onChange,
}: FeedCreatorFieldConfig & {
  value: string;
  showSteamWishlistHint: boolean;
  invalid: boolean;
  disabled: boolean;
  detectionStatus: FeedTypeDetectionStatus;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  const hintId = showSteamWishlistHint ? `${id}-hint` : undefined;
  const errorId = `${id}-error`;
  const descriptionIds = [hintId, invalid ? errorId : undefined].filter(Boolean).join(' ');
  const label = t(labelKey);

  return (
    <div className={`field field--${id}${invalid ? ' field--invalid' : ''}`}>
      {id === 'type' ? (
        <>
          <span id="type-label" className="field__label">{label}</span>
          <FeedTypePicker
            value={value}
            disabled={disabled}
            invalid={invalid}
            errorId={errorId}
            onChange={onChange}
          />
          <FeedTypeDetectionMessage status={detectionStatus} />
        </>
      ) : (
        <>
          <label className="field__label" htmlFor={id}>{label}</label>
          <div className="field__control">
            <input
              type={type}
              id={id}
              name={id}
              value={value}
              onChange={(event) => onChange(event.target.value)}
              autoComplete={id === 'url' ? 'url' : 'off'}
              placeholder={placeholderKey ? t(placeholderKey) : undefined}
              aria-describedby={descriptionIds || undefined}
              aria-invalid={invalid ? 'true' : undefined}
              disabled={disabled}
              required
            />
          </div>
        </>
      )}
      {showSteamWishlistHint && (
        <p id={hintId} className="field__hint">
          <Trans
            i18nKey="creator.steamWishlistHint"
            components={{
              wishlist: <a href="https://store.steampowered.com/wishlist/" target="_blank" rel="noreferrer" />,
            }}
          />
        </p>
      )}
      {invalid ? <p id={errorId} className="field__error" role="alert">{t(errorKey)}</p> : null}
    </div>
  );
}

function FeedTypeDetectionMessage({ status }: { status: FeedTypeDetectionStatus }) {
  const { t } = useTranslation();
  if (status.state === 'idle') return null;

  const message = status.state === 'detecting'
    ? t('creator.detectingType')
    : status.state === 'success'
    ? t('creator.typeDetected', { confidence: Math.round(status.confidence * 100) })
    : status.state === 'uncertain'
      ? t('creator.typeUncertain')
      : t('creator.typeDetectionError');
  return (
    <p className={`creator__detection creator__detection--${status.state}`} role="status">
      {message}
    </p>
  );
}
