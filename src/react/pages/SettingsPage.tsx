import { useRef } from 'react';
import { useTranslation } from 'react-i18next';

import '../../styles/settings-page.css';

import { FeedPriorityPicker } from '../components/FeedPriorityPicker';
import { CheckIcon } from '../components/Icons';
import { PasskeySettings } from '../components/PasskeySettings';
import { McpSettings } from '../components/McpSettings';
import { InboxPicker } from '../components/InboxPicker';
import { NsfwPicker } from '../components/NsfwPicker';
import { SettingsChoices } from '../components/SettingsChoices';
import { SettingLabel } from '../components/SettingSwitch';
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
        <span className="ui-check-label"><CheckIcon size={16} strokeWidth={2.3} />{t('settings.autosave')}</span>
      </header>

      <SettingsSection section="general">
        <FeedPriorityPicker />
        <InboxPicker />
      </SettingsSection>
      <SettingsSection section="reader">
        <SettingsChoices
          title={t('settings.readerView')}
          variant="reader"
          options={[
            { value: 'review', labelKey: 'settings.review' },
            { value: 'scroll', labelKey: 'settings.scroll' },
          ]}
          value={readerMode}
          onSelect={setDefaultReaderMode}
        />
        <SettingsChoices
          title={t('settings.itemOrder')}
          variant="reader"
          options={[
            { value: 'desc', labelKey: 'settings.newestFirst' },
            { value: 'asc', labelKey: 'settings.oldestFirst' },
          ]}
          value={itemOrder}
          onSelect={setItemOrder}
        />
        <ViewingThreshold />
      </SettingsSection>
      <SettingsSection section="appearance">
        <ThemeOptions theme={theme} onThemeChange={selectTheme} />
      </SettingsSection>
      <SettingsSection section="content">
        <NsfwPicker />
      </SettingsSection>
      <PasskeySettings heading={<CardTitle section="security" />} />
      <details className="settings-page__plugins">
        <summary><CardTitle section="plugins" /></summary>
        <PluginSettings />
      </details>
      <McpSettings heading={<CardTitle section="mcp" />} />
    </section>
  );
}

const icons = {
  security: 'M6 10V7a6 6 0 0 1 12 0v3M4 10h16v12H4zM12 15v2',
  general: 'M4 6h5m5 0h6M4 18h10m5 0h1M9 3v6m6 6v6M4 12h10m5 0h1M17 9v6',
  reader: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  appearance: 'M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z',
  content: 'M12 3 3 7v5q1 6 9 10 8-4 9-10V7Z M9 12l2 2 4-5',
  plugins: 'M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v6H3zM14 18h7m-3.5-3.5v7',
  mcp: 'M14 5a5 5 0 1 1-1 8l-8 8H2v-4l8-8a5 5 0 0 1 4-4Z M16 8h.1',
};

function CardTitle({ section }: { section: keyof typeof icons }) {
  const { t } = useTranslation();
  return (
    <h2>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icons[section]} /></svg>
      {section === 'mcp' ? 'MCP' : t(`settings.${section}`)}
    </h2>
  );
}

function SettingsSection({ section, children }: { section: keyof typeof icons; children: React.ReactNode }) {
  return (
    <section className="settings-page__section">
      <CardTitle section={section} />
      {children}
    </section>
  );
}

function ViewingThreshold() {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const title = t('settings.viewedThreshold');

  function update(field: HTMLInputElement) {
    if (field.validity.valid && Number.isSafeInteger(field.valueAsNumber * 1000)) {
      saveViewedSeconds(field.valueAsNumber);
    }
  }

  function step(direction: 'stepUp' | 'stepDown') {
    const field = input.current!;
    field[direction]();
    update(field);
  }

  return (
    <div className="settings-row">
      <SettingLabel title={title} description={t('settings.viewedThresholdHelp')} />
      <div className="settings-page__threshold">
        <button type="button" aria-label={t('settings.decreaseThreshold')} onClick={() => step('stepDown')}>−</button>
        <input ref={input} aria-label={title} type="number" min={1} step={1} inputMode="numeric" required
          defaultValue={readViewedSeconds()}
          onChange={({ currentTarget }) => update(currentTarget)}
          onBlur={({ currentTarget }) => { currentTarget.value = String(readViewedSeconds()); }}
        />
        <button type="button" aria-label={t('settings.increaseThreshold')} onClick={() => step('stepUp')}>+</button>
      </div>
    </div>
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
                  role="switch"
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
