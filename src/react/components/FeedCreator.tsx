import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';

import '../../styles/feed-creator.css';
import { FEED_SUBSCRIPTION_PRESETS, type FeedSubscriptionPresetType } from '../domain/feedSubscriptionPresets';
import { INBOX_FEED } from '../domain/inbox';
import { useInboxPreferences } from '../state/inboxPreferencesContext';
import { FeedCreatorActions } from './FeedCreatorActions';
import { FeedCreatorFields } from './FeedCreatorFields';
import type { FeedCreatorModel } from './feedCreatorTypes';

const CREATOR_MODES = ['preset', 'url'] as const;
type CreatorMode = (typeof CREATOR_MODES)[number];

export function FeedCreator({ drafts, presets }: {
  drafts: Record<CreatorMode, FeedCreatorModel>;
  presets: {
    added: ReadonlySet<FeedSubscriptionPresetType>;
    isLoading: boolean;
    errorMessage: string;
    retry: () => void;
  };
}) {
  const { t } = useTranslation();
  const { isInboxEnabled } = useInboxPreferences();
  const [mode, setMode] = useState<CreatorMode>('preset');
  const {
    feed,
    hasChosenPreset,
    fields,
    submitted,
    saveStatus,
    saveErrorCode,
    isSaving,
    isAlreadyAdded,
    isFeedFieldValid,
    applyPreset,
    updateFeed,
    submitFeed,
  } = drafts[mode];
  const showFields = mode === 'url' || hasChosenPreset;
  const visiblePresets = FEED_SUBSCRIPTION_PRESETS.filter(({ type }) => isInboxEnabled || type !== INBOX_FEED.type);
  const presetsUnavailable = presets.isLoading || Boolean(presets.errorMessage);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submitFeed();
  }

  return (
    <section className="creator" aria-label={t('pages.createFeed')}>
      <fieldset className="creator__modes" disabled={isSaving}>
        <legend className="sr-only">{t('creator.mode.label')}</legend>
        {CREATOR_MODES.map((option) => (
          <label key={option} className="creator__mode">
            <input
              className="sr-only"
              type="radio"
              name="feed-creation-mode"
              value={option}
              checked={mode === option}
              onChange={() => setMode(option)}
            />
            <span>{t(`creator.mode.${option}`)}</span>
          </label>
        ))}
      </fieldset>
      <form key={mode} className="creator__form" onSubmit={onSubmit} noValidate>
        {mode === 'preset' && (
          <div className="creator__presets" role="group" aria-label={t('creator.presets.heading')}>
            {visiblePresets.map(({ type, url, copyKey, mark }) => {
              const title = t(`creator.presets.${copyKey}.title`);
              const isAdded = presets.added.has(type);
              const isSelected = feed.type === type && feed.url === url;
              return (
                <button
                  key={type}
                  className="creator__preset"
                  type="button"
                  aria-label={isAdded ? t('creator.presets.addedLabel', { title }) : title}
                  aria-pressed={isAdded ? undefined : isSelected}
                  disabled={isAdded || isSaving || presetsUnavailable}
                  onClick={() => applyPreset({ type, url, title })}
                >
                  <span className="creator__preset-mark" aria-hidden="true">{mark}</span>
                  <span className="creator__preset-copy">
                    <span className="creator__preset-name">{t(`creator.presets.${copyKey}.name`)}</span>
                    <span className="creator__preset-description">{t(`creator.presets.${copyKey}.description`)}</span>
                  </span>
                  {isAdded
                    ? <span className="creator__preset-status" aria-hidden="true">✓ {t('creator.alreadyAdded')}</span>
                    : <span className="creator__preset-action" aria-hidden="true">{isSelected ? '✓' : '+'}</span>}
                </button>
              );
            })}
          </div>
        )}
        {mode === 'preset' && presets.isLoading && <div role="status">{t('feed.loadingPeriod')}</div>}
        {mode === 'preset' && presets.errorMessage && (
          <div className="creator__actions">
            <span role="alert">{presets.errorMessage}</span>
            <button type="button" className="ui-button--secondary" onClick={presets.retry}>
              {t('live.tryAgain')}
            </button>
          </div>
        )}
        {showFields && fields.length > 0 && (
          <FeedCreatorFields
            fields={fields}
            feed={feed}
            submitted={submitted}
            isSaving={isSaving}
            isFeedFieldValid={isFeedFieldValid}
            updateFeed={updateFeed}
          />
        )}
        {(showFields || saveStatus === 'success') && (
          <FeedCreatorActions
            saveStatus={saveStatus}
            saveErrorCode={saveErrorCode}
            isSaving={isSaving}
            isAlreadyAdded={isAlreadyAdded}
            showSubmit={showFields}
          />
        )}
      </form>
    </section>
  );
}
