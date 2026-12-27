import { useTranslation } from 'react-i18next';

import '../../styles/settings-page.css';

import { FeedPriorityPicker } from '../components/FeedPriorityPicker';
import { McpSettings } from '../components/McpSettings';
import { InboxPicker } from '../components/InboxPicker';
import { NsfwPicker } from '../components/NsfwPicker';
import { SettingsChoices } from '../components/SettingsChoices';
import { ThemeOptions } from '../components/ThemeOptions';
import { PluginSettingsFields } from '../components/PluginSettingsFields';
import { feedPluginCatalog } from '../domain/feedItemProviderPresentation';
import {
  useDefaultReaderMode,
  setDefaultReaderMode,
} from '../state/readerMode';
import { usePluginPreferences } from '../state/pluginPreferencesContext';
import { useReaderItemOrderPreferences } from '../state/readerItemOrderPreferencesContext';
import { readViewedSeconds, saveViewedSeconds } from '../state/viewedThreshold';
import { useThemePreference } from '../components/useThemePreference';

export function SettingsPage() {
  const { t } = useTranslation();
  const readerMode = useDefaultReaderMode();
  const { itemOrder, setItemOrder } = useReaderItemOrderPreferences();
  const { theme, selectTheme } = useThemePreference();

  return (
    <section className="settings-page" aria-labelledby="settings-page-title">
      <header className="settings-page__header">
        <h1 id="settings-page-title">{t('pages.settings')}</h1>
        <p>{t('settings.description')}</p>
      </header>

      <SettingsSection title={t('settings.general')}>
        <FeedPriorityPicker />
        <InboxPicker />
      </SettingsSection>
      <SettingsSection title={t('settings.reader')}>
        <SettingsChoices
          title={t('settings.readerView')}
          variant="reader"
          options={[
            { value: 'review', labelKey: 'settings.review', icon: '✓' },
            { value: 'scroll', labelKey: 'settings.scroll', icon: '↕' },
          ]}
          value={readerMode}
          onSelect={setDefaultReaderMode}
        />
        <SettingsChoices
          title={t('settings.itemOrder')}
          variant="reader"
          options={[
            { value: 'desc', labelKey: 'settings.newestFirst', icon: '↓' },
            { value: 'asc', labelKey: 'settings.oldestFirst', icon: '↑' },
          ]}
          value={itemOrder}
          onSelect={setItemOrder}
        />
        <div className="settings-menu__section">
          <label className="settings-page__threshold">
            <span className="settings-menu__section-title">{t('settings.viewedThreshold')}</span>
            <input type="number" min={1} step={1} inputMode="numeric" required
              aria-describedby="viewed-threshold-help" defaultValue={readViewedSeconds()}
              onChange={({ currentTarget }) => {
                if (currentTarget.validity.valid && Number.isSafeInteger(currentTarget.valueAsNumber * 1000)) {
                  saveViewedSeconds(currentTarget.valueAsNumber);
                }
              }}
              onBlur={({ currentTarget }) => { currentTarget.value = String(readViewedSeconds()); }}
            />
          </label>
          <span id="viewed-threshold-help" className="settings-menu__content-description">
            {t('settings.viewedThresholdHelp')}
          </span>
        </div>
      </SettingsSection>
      <SettingsSection title={t('settings.content')}>
        <NsfwPicker />
      </SettingsSection>
      <SettingsSection title="MCP">
        <McpSettings />
      </SettingsSection>
      <SettingsSection title={t('settings.plugins')}>
        <PluginSettings />
      </SettingsSection>
      <SettingsSection title={t('settings.appearance')}>
        <ThemeOptions theme={theme} onThemeChange={selectTheme} />
      </SettingsSection>
    </section>
  );
}

function SettingsSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="settings-page__section">
      <h2>{title}</h2>
      <div className="settings-page__section-content">{children}</div>
    </section>
  );
}

function PluginSettings() {
  const { t } = useTranslation();
  const {
    disabledPlugins,
    isPluginEnabled,
    setPluginEnabled,
    enableAllPlugins,
  } = usePluginPreferences();
  const plugins = [...feedPluginCatalog].sort((left, right) => left.title.localeCompare(right.title));

  return (
    <div className="plugin-settings">
      {disabledPlugins.size > 0 ? (
        <button className="ui-button--secondary plugin-settings__enable-all" type="button" onClick={enableAllPlugins}>
          {t('settings.enableAllPlugins')}
        </button>
      ) : null}
      <div className="plugin-settings__list">
        {plugins.map((plugin) => {
          const enabled = isPluginEnabled(plugin.id);
          return (
            <div className="plugin-settings__item" key={plugin.id}>
              <label className="plugin-settings__toggle">
                <span>{plugin.title}</span>
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(event) => setPluginEnabled(plugin.id, event.target.checked)}
                />
              </label>
              {plugin.settings?.length ? (
                <PluginSettingsFields pluginId={plugin.id} schema={plugin.settings} disabled={!enabled} />
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
