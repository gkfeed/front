import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';

import '../../styles/feeds.css';
import '../../styles/feed-card.css';
import '../../styles/feed-creator.css';
import { FEED_SUBSCRIPTION_PRESETS, type FeedSubscriptionPresetType } from '../domain/feedSubscriptionPresets';
import { INBOX_FEED } from '../domain/inbox';
import { useInboxPreferences } from '../state/inboxPreferencesContext';
import { FeedCreatorActions } from './FeedCreatorActions';
import { FeedCreatorFields } from './FeedCreatorFields';
import { getFeedTypeIcon } from './feedIcons';
import { CheckIcon } from './Icons';
import type { FeedCreatorModel } from './feedCreatorTypes';
import { StateMessage } from './StateMessage';

// Shikimori's stylized 赤 mark.
const SHIKIMORI_ICON = 'M11 8Q18 10 25 8Q40 7 39 15Q36 13 27 13L15 12Q12 11 11 8ZM14 14Q8 17 20 17L35 19Q41 20 40 24Q36 21 24 21L13 22Q7 22 9 16Q10 13 14 14ZM5 25Q15 24 27 23Q42 21 43 27L41 30Q38 28 34 28L36 35L41 41Q43 46 38 44L32 39Q30 36 30 28H27L28 39Q27 44 24 43L19 38L23 39V29L18 30L19 37L12 44H8Q15 37 15 31L10 32Q5 32 5 25Z';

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
  const manualTypeRequired = saveStatus === 'error'
    && (saveErrorCode === 'type_required' || saveErrorCode === 'detection_unavailable');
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
      <form key={mode} className={`creator__form creator__form--${mode}`} onSubmit={onSubmit} noValidate>
        {mode === 'preset' && (
          <div className="feed-rows creator__presets" role="group" aria-label={t('creator.presets.heading')}>
            {visiblePresets.map(({ type, url, copyKey }) => {
              const title = t(`creator.presets.${copyKey}.title`);
              const isAdded = presets.added.has(type);
              const isSelected = feed.type === type && feed.url === url;
              return (
                <button
                  key={type}
                  className="feed creator__preset"
                  type="button"
                  aria-label={isAdded ? t('creator.presets.addedLabel', { title }) : title}
                  aria-pressed={isAdded ? undefined : isSelected}
                  disabled={isAdded || isSaving || presetsUnavailable}
                  onClick={() => applyPreset(type === INBOX_FEED.type ? INBOX_FEED : { type, url, title })}
                >
                  <span className="feed__type-logo" aria-hidden="true">
                    <svg viewBox="0 0 48 48">
                      <path fill="currentColor" d={type === 'shiki:ongoing' ? SHIKIMORI_ICON : getFeedTypeIcon(type).path} />
                    </svg>
                  </span>
                  <span className="feed__title">{t(`creator.presets.${copyKey}.name`)}</span>
                  <span className="feed__url">{t(`creator.presets.${copyKey}.description`)}</span>
                  {isAdded
                    ? (
                      <span className="creator__preset-status ui-check-label" aria-hidden="true">
                        <CheckIcon size={16} strokeWidth={2.3} />{t('creator.alreadyAdded')}
                      </span>
                    )
                    : (
                      <span className="creator__preset-action" aria-hidden="true">
                        <svg width="22" height="22" viewBox="0 0 24 24">
                          <path d={isSelected ? 'm5 12 4 4 10-10' : 'M5 12h14M12 5v14'}
                            fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                        </svg>
                      </span>
                    )}
                </button>
              );
            })}
          </div>
        )}
        {mode === 'preset' && presets.isLoading && <p className="creator__loading" role="status">{t('feed.loadingPeriod')}</p>}
        {mode === 'preset' && presets.errorMessage && (
          <StateMessage kind="error" compact title={t('feed.errorTitle')} message={presets.errorMessage}>
            <button type="button" className="ui-button--secondary" onClick={presets.retry}>{t('live.tryAgain')}</button>
          </StateMessage>
        )}
        {showFields && fields.length > 0 && (
          <FeedCreatorFields
            byLink={mode === 'url'}
            manualTypeRequired={manualTypeRequired}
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
            manualTypeRequired={manualTypeRequired}
            isSaving={isSaving}
            isAlreadyAdded={isAlreadyAdded}
            showSubmit={showFields}
          />
        )}
      </form>
    </section>
  );
}
