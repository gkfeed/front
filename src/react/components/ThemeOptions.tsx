import { useTranslation } from 'react-i18next';

import { themes, type Theme } from '../theme';

const themeLabelKeys: Record<Theme, string> = {
  latte: 'settings.themeLatte',
  mocha: 'settings.themeMocha',
};

const themeAriaLabelKeys: Record<Theme, string> = {
  latte: 'settings.themeLatteAria',
  mocha: 'settings.themeMochaAria',
};

export function ThemeOptions({
  theme,
  onThemeChange,
}: {
  theme: Theme;
  onThemeChange: (theme: Theme) => void;
}) {
  const { t } = useTranslation();

  return (
    <div className="settings-menu__options" role="radiogroup" aria-label={t('settings.appearance')}>
      {themes.map(({ value }) => (
        <button
          className="settings-menu__option"
          data-theme-option={value}
          key={value}
          type="button"
          role="radio"
          aria-checked={value === theme}
          aria-label={t('settings.theme', { theme: t(themeAriaLabelKeys[value]) })}
          onClick={() => onThemeChange(value)}
        >
          {t(themeLabelKeys[value])}
          <span className="theme-swatch" aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}
