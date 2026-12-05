import { useTranslation } from 'react-i18next';

import type { FeedPluginId, PluginSettingDefinition } from '../domain/feedItemProviderPresentation';
import { usePluginSettings } from '../state/pluginSettingsContext';
import { SettingsChoices } from './SettingsChoices';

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
    <SettingsChoices
      title={label}
      description={description}
      variant="tiktok"
      options={options}
      value={value}
      onSelect={onSelect}
    />
  );
}
