import { useTranslation } from 'react-i18next';

import { SettingLabel } from './SettingSwitch';

type SettingsChoicesProps<Value extends string | boolean> = {
  title: string;
  description?: string;
  groupLabel?: string;
  variant: 'reader' | 'nsfw' | 'tiktok';
  options: readonly { value: Value; labelKey: string; icon?: string }[];
  value: Value;
  onSelect: (value: Value) => void;
};

export function SettingsChoices<Value extends string | boolean>({
  title, description, groupLabel = title, variant, options, value, onSelect,
}: SettingsChoicesProps<Value>) {
  const { t } = useTranslation();

  return (
    <div className="settings-menu__section">
      {description ? <SettingLabel title={title} description={description} /> : <span>{title}</span>}
      <div className="settings-menu__choices" data-variant={variant} role="radiogroup" aria-label={groupLabel}>
        {options.map((option) => (
          <button
            key={String(option.value)}
            type="button"
            className="settings-menu__choice"
            role="radio"
            aria-checked={value === option.value}
            data-selected={value === option.value || undefined}
            onClick={() => onSelect(option.value)}
          >
            {option.icon && <span aria-hidden="true">{option.icon}</span>}
            {t(option.labelKey)}
          </button>
        ))}
      </div>
    </div>
  );
}
