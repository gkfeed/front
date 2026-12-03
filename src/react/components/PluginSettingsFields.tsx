import { useTranslation } from 'react-i18next';

import type { FeedPluginId, PluginSettingDefinition } from '../domain/feedItemProviderPresentation';
import { usePluginSettings } from '../state/usePluginSettings';

export function PluginSettingsFields({ pluginId, schema, disabled }: {
  pluginId: FeedPluginId;
  schema: readonly PluginSettingDefinition[];
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const { values, setValue } = usePluginSettings(pluginId);
  return (
    <fieldset className="plugin-settings__nested" disabled={disabled}>
      {pluginId === 'tiktok' ? schema.map((field) => (
        <TikTokSetting
          key={field.id}
          field={field}
          value={values[field.id] ?? field.defaultValue}
          onSelect={(value) => setValue(field.id, value)}
        />
      )) : schema.map((field) => (
        <label className="plugin-settings__toggle" key={field.id}>
          <span>{t(field.labelKey)}</span>
          {field.type === 'boolean' ? (
            <input type="checkbox" checked={values[field.id] === true} onChange={(event) => setValue(field.id, event.target.checked)} />
          ) : (
            <select value={String(values[field.id] ?? field.defaultValue)} onChange={(event) => setValue(field.id, event.target.value)}>
              {field.options.map((option) => <option key={option.value} value={option.value}>{t(option.labelKey)}</option>)}
            </select>
          )}
        </label>
      ))}
    </fieldset>
  );
}

function TikTokSetting({ field, value, onSelect }: {
  field: PluginSettingDefinition;
  value: string | boolean;
  onSelect: (value: string | boolean) => void;
}) {
  const { t } = useTranslation();
  const options = field.type === 'boolean' ? [
    { value: false, labelKey: 'settings.showTikTok', icon: '○' },
    { value: true, labelKey: 'settings.hideTikTok', icon: '⊘' },
  ] : field.options;
  const label = t(field.labelKey);
  const description = t(field.type === 'boolean' ? 'settings.tiktokDescription' : 'settings.tiktokPlaybackDescription');

  return (
    <div className="settings-menu__section">
      <span className="settings-menu__section-title">{label}</span>
      <span className="settings-menu__content-description">{description}</span>
      <div className="settings-menu__tiktok-options" role="radiogroup" aria-label={label}>
        {options.map((option) => (
          <button
            key={String(option.value)}
            type="button"
            className="settings-menu__tiktok-option"
            role="radio"
            aria-checked={value === option.value}
            data-selected={value === option.value || undefined}
            onClick={() => onSelect(option.value)}
          >
            {'icon' in option && <span aria-hidden="true">{option.icon}</span>}
            {t(option.labelKey)}
          </button>
        ))}
      </div>
    </div>
  );
}
