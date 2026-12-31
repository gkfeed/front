import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import '../../styles/live.css';
import '../../styles/reader.css';
import { useLivePageModel } from '../adapters/live/useLivePageModel';
import { liveProviderRegistry, type LiveProviderAdapter } from '../components/live/liveProviderRegistry';
import { RefreshIcon } from '../components/Icons';
import { usePluginPreferences } from '../state/pluginPreferencesContext';
import { PluginRenderBoundary } from '../components/PluginRenderBoundary';
import { StateMessage } from '../components/StateMessage';

const COLLAPSED_EVENT_COUNT = 6;

export function LivePage() {
  const { t, i18n } = useTranslation();
  const { disabledPlugins } = usePluginPreferences();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const enabledProviderKey = liveProviderRegistry.filter((provider) => (
    !disabledPlugins.has(provider.id)
  )).map((provider) => provider.id).join(',');
  const enabledProviders = useMemo(() => liveProviderRegistry.filter((provider) => (
    enabledProviderKey.split(',').includes(provider.id)
  )), [enabledProviderKey]);
  const model = useLivePageModel(t, enabledProviders);
  const adapters = useMemo(
    () => new Map<string, LiveProviderAdapter>(model.adapters.map((adapter) => [adapter.id, adapter])),
    [model.adapters],
  );
  const visibleSections = model.sections.filter((section) => (
    section.events.length > 0 || (section.state !== 'healthy'
      && !(section.state === 'loading' && section.category.hideWhileLoading))
  ));
  const showSearch = !model.scanComplete && !model.hasFreshEvents;
  const checking = !model.scanComplete || model.refreshing;
  const refreshLabel = checking ? t('live.refreshing') : t('live.refresh');
  const status = checking
    ? t('live.indexing', { count: model.scannedItems })
    : model.lastSuccessfulAt == null
      ? t('live.indexComplete')
      : t('live.lastUpdated', {
        time: new Intl.DateTimeFormat(i18n.language, { hour: '2-digit', minute: '2-digit' })
          .format(model.lastSuccessfulAt),
      });
  const showEmpty = model.scanComplete
    && model.sections.every((section) => section.events.length === 0 && section.state === 'healthy');

  const noProviders = enabledProviders.length === 0;
  // Nothing is known about the feeds yet, so "no live events" would be a guess.
  const loadFailed = showEmpty && !noProviders && Boolean(model.scanError)
    && model.candidates.length === 0 && model.lastSuccessfulAt == null;
  const showNoEvents = showEmpty && (noProviders || !model.scanError);

  return (
    <section className="live" aria-labelledby="live-page-title">
      <h1 id="live-page-title" className="sr-only">{t('pages.live')}</h1>
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {model.hasFreshEvents ? t('live.resultsUpdated') : showSearch ? t('live.searching') : ''}
      </p>

      {visibleSections.map((section) => {
        const isExpanded = expanded[section.category.id] ?? false;
        const visibleEvents = isExpanded
          ? section.events
          : section.events.slice(0, COLLAPSED_EVENT_COUNT);
        return (
          <section className="live-section" key={section.category.id} aria-labelledby={`live-${section.category.id}`}>
            <div className="live-section__heading">
              <h2 id={`live-${section.category.id}`}>{t(section.category.titleKey)}</h2>
              {section.state === 'warning' ? <span role="status">{t('live.partialWarning')}</span> : null}
            </div>
            {section.state === 'loading' && section.events.length === 0 ? (
              <div className={`live-section__items live-section__items--${section.category.layout}`} aria-label={t('live.loadingCategory')}>
                {Array.from({ length: 3 }, (_, index) => <div className="live-event-skeleton" key={index} />)}
              </div>
            ) : null}
            {section.state === 'error' && section.events.length === 0 ? (
              <StateMessage kind="error" compact headingLevel={3} title={t('live.providerError')} message={t('app.loadErrorHint')}>
                <button type="button" className="ui-button--secondary" onClick={model.refresh}>{t('live.tryAgain')}</button>
              </StateMessage>
            ) : null}
            {visibleEvents.length > 0 ? (
              <div className={`live-section__items live-section__items--${section.category.layout}`}>
                {visibleEvents.map((event) => {
                  const adapter = adapters.get(event.candidate.providerId);
                  return adapter ? (
                    <div key={event.candidate.key}>
                      <PluginRenderBoundary pluginId={adapter.id} fallback={(
                        <a href={event.candidate.item.link} target="_blank" rel="noreferrer">{event.candidate.item.title}</a>
                      )}>
                        <LiveProviderContent adapter={adapter} {...{
                          event,
                          t,
                          onPlaybackChange: (isOpen) => model.onPlaybackChange(event.candidate.key, isOpen),
                        }} />
                      </PluginRenderBoundary>
                    </div>
                  ) : null;
                })}
              </div>
            ) : null}
            {section.events.length > COLLAPSED_EVENT_COUNT ? (
              <button
                type="button"
                className="live-section__expand ui-button--secondary"
                aria-expanded={isExpanded}
                onClick={() => setExpanded((current) => ({ ...current, [section.category.id]: !isExpanded }))}
              >
                {isExpanded ? t('live.showLess') : t('live.showAll', { count: section.events.length })}
              </button>
            ) : null}
          </section>
        );
      })}

      {showSearch ? (
        <div className="live__state" role="status">
          <span className="live__spinner" aria-hidden="true" />
          <p>{t('live.searching')}</p>
        </div>
      ) : null}

      {loadFailed ? (
        <StateMessage kind="error" title={t('live.loadError')} message={model.scanErrorHint}>
          <button type="button" className="ui-button--secondary" onClick={model.refresh}>{t('live.tryAgain')}</button>
        </StateMessage>
      ) : showNoEvents ? (
        <div className="live__state live__state--empty">
          <svg aria-hidden="true" width="32" height="32" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="2" fill="currentColor" />
            <path
              d="M8 8a5.66 5.66 0 0 0 0 8m8-8a5.66 5.66 0 0 1 0 8M5 5a9.9 9.9 0 0 0 0 14M19 5a9.9 9.9 0 0 1 0 14"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
            />
          </svg>
          <h2>{noProviders ? t('live.noProviders') : t('live.noEvents')}</h2>
          <p>{noProviders ? t('live.noProvidersText') : t('live.noEventsText')}</p>
          {noProviders ? <Link className="ui-button--secondary" to="/settings">{t('live.openSettings')}</Link> : null}
        </div>
      ) : showEmpty ? (
        <div className="live__state">
          <h2>{t('live.noEventsAfterError')}</h2>
          <p>{t('live.noEventsText')}</p>
        </div>
      ) : null}

      {enabledProviders.length > 0 && !loadFailed ? (
        <div className="live__status-row">
          <span role="status" className={model.scanError ? 'live__warning' : undefined}>
            {model.scanError || status}
          </span>
          <button
            type="button"
            className="live__refresh"
            aria-label={refreshLabel}
            title={refreshLabel}
            aria-disabled={checking}
            onClick={checking ? undefined : model.refresh}
          >
            <RefreshIcon />
          </button>
        </div>
      ) : null}
    </section>
  );
}

// Invoke the extension in a descendant render so the boundary can catch it.
function LiveProviderContent({ adapter, ...props }: {
  adapter: LiveProviderAdapter;
} & Parameters<LiveProviderAdapter['render']>[0]) {
  return adapter.render(props);
}
