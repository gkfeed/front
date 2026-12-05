import { useTranslation } from 'react-i18next';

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
  const className = `settings-menu__${variant}-option`;

  return (
    <div className="settings-menu__section">
      <span className="settings-menu__section-title">{title}</span>
      {description && <span className="settings-menu__content-description">{description}</span>}
      <div className={`${className}s`} role="radiogroup" aria-label={groupLabel}>
        {options.map((option) => (
          <button
            key={String(option.value)}
            type="button"
            className={className}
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
