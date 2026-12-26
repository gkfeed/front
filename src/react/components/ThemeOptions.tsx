import { useTranslation } from 'react-i18next';

import { themes, type Theme } from '../theme';

const themeLabelKeys: Record<Theme, string> = {
  latte: 'settings.themeLatte',
  mocha: 'settings.themeMocha',
};

const themeDescriptionKeys: Record<Theme, string> = {
  latte: 'settings.descriptionLatte',
  mocha: 'settings.descriptionMocha',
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
    <div className="settings-menu__section">
      <span className="settings-menu__section-title">{t('settings.appearance')}</span>
      <div className="settings-menu__options" role="radiogroup" aria-label={t('settings.appearance')}>
        {themes.map((option) => {
          const selected = option.value === theme;
          return (
            <button
              className="settings-menu__option"
              data-theme-option={option.value}
              data-selected={selected || undefined}
              key={option.value}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={t('settings.theme', { theme: t(themeAriaLabelKeys[option.value]) })}
              onClick={() => onThemeChange(option.value)}
            >
              <ThemeSwatch theme={option.value} />
              <span className="settings-menu__option-copy">
                <strong>{t(themeLabelKeys[option.value])}</strong>
                <small>{t(themeDescriptionKeys[option.value])}</small>
              </span>
              <span className="settings-menu__check" aria-hidden="true">✓</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ThemeSwatch({ theme }: { theme: Theme }) {
  return <span className="theme-swatch" data-theme-swatch={theme} aria-hidden="true"><span /></span>;
}
