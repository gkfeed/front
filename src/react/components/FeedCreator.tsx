import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';

import '../../styles/feed-creator.css';
import { FEED_SUBSCRIPTION_PRESETS } from '../domain/feedSubscriptionPresets';
import { FeedCreatorActions } from './FeedCreatorActions';
import { FeedCreatorFields } from './FeedCreatorFields';
import type { FeedCreatorModel } from './feedCreatorTypes';

const CREATOR_MODES = ['preset', 'url'] as const;
type CreatorMode = (typeof CREATOR_MODES)[number];

export function FeedCreator({ drafts }: { drafts: Record<CreatorMode, FeedCreatorModel> }) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<CreatorMode>('preset');
  const {
    feed,
    hasChosenPreset,
    fields,
    submitted,
    saveStatus,
    detectionStatus,
    isSaving,
    isFeedFieldValid,
    applyPreset,
    updateFeed,
    submitFeed,
  } = drafts[mode];
  const showFields = mode === 'url' || hasChosenPreset;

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
            {FEED_SUBSCRIPTION_PRESETS.map(({ type, url, copyKey, mark }) => {
              const title = t(`creator.presets.${copyKey}.title`);
              const isSelected = feed.type === type && feed.url === url;
              return (
                <button
                  key={type}
                  className="creator__preset"
                  type="button"
                  aria-label={title}
                  aria-pressed={isSelected}
                  disabled={isSaving}
                  onClick={() => applyPreset({ type, url, title })}
                >
                  <span className="creator__preset-mark" aria-hidden="true">{mark}</span>
                  <span className="creator__preset-copy">
                    <span className="creator__preset-name">{t(`creator.presets.${copyKey}.name`)}</span>
                    <span className="creator__preset-description">{t(`creator.presets.${copyKey}.description`)}</span>
                  </span>
                  <span className="creator__preset-action" aria-hidden="true">{isSelected ? '✓' : '+'}</span>
                </button>
              );
            })}
          </div>
        )}
        {showFields && (
          <FeedCreatorFields
            fields={fields}
            feed={feed}
            submitted={submitted}
            isSaving={isSaving}
            detectionStatus={detectionStatus}
            isFeedFieldValid={isFeedFieldValid}
            updateFeed={updateFeed}
          />
        )}
        {(showFields || saveStatus === 'success') && (
          <FeedCreatorActions saveStatus={saveStatus} isSaving={isSaving} showSubmit={showFields} />
        )}
      </form>
    </section>
  );
}
