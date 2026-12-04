import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';

import '../../styles/feed-creator.css';
import { FEED_SUBSCRIPTION_PRESETS } from '../domain/feedSubscriptionPresets';
import { FeedCreatorActions } from './FeedCreatorActions';
import { FeedCreatorFields } from './FeedCreatorFields';
import type { FeedCreatorModel } from './feedCreatorTypes';

export type { FeedCreatorModel } from './feedCreatorTypes';

export function FeedCreator({ model }: { model: FeedCreatorModel }) {
  const { t } = useTranslation();
  const {
    feed,
    fields,
    submitted,
    saveStatus,
    detectionStatus,
    isSaving,
    isFeedFieldValid,
    applyPreset,
    updateFeed,
    submitFeed,
  } = model;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submitFeed();
  }

  return (
    <section className="creator" aria-labelledby="feed-create-title">
      <form className="creator__form" onSubmit={onSubmit} noValidate>
        <h1 id="feed-create-title" className="page-title">{t('pages.createFeed')}</h1>
        <div className="creator__presets" role="group" aria-labelledby="feed-presets-title">
          <h2 id="feed-presets-title" className="field__label">{t('creator.presets.heading')}</h2>
          <div className="creator__preset-buttons">
            {FEED_SUBSCRIPTION_PRESETS.map(({ type, url, titleKey }) => {
              const title = t(titleKey);
              return (
                <button
                  key={type}
                  className="ui-button--secondary"
                  type="button"
                  disabled={isSaving}
                  onClick={() => applyPreset({ type, url, title })}
                >
                  {title}
                </button>
              );
            })}
          </div>
        </div>
        <FeedCreatorFields
          fields={fields}
          feed={feed}
          submitted={submitted}
          isSaving={isSaving}
          detectionStatus={detectionStatus}
          isFeedFieldValid={isFeedFieldValid}
          updateFeed={updateFeed}
        />
        <FeedCreatorActions saveStatus={saveStatus} isSaving={isSaving} />
      </form>
    </section>
  );
}
