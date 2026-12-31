import { useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { SettingLabel } from './SettingSwitch';

type SettingsChoicesProps<Value extends string | boolean> = {
  title: string;
  description?: string;
  groupLabel?: string;
  variant: 'reader' | 'nsfw' | 'tiktok';
  options: readonly { value: Value; labelKey: string }[];
  value: Value;
  onSelect: (value: Value) => void;
};

export function SettingsChoices<Value extends string | boolean>({
  title, description, groupLabel = title, variant, options, value, onSelect,
}: SettingsChoicesProps<Value>) {
  const { t } = useTranslation();
  const choices = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const group = choices.current;
    if (!group || typeof ResizeObserver === 'undefined') return;

    const updateLayout = () => {
      // Always measure the equal-width row, including when a stacked group grows.
      group.removeAttribute('data-stacked');
      const labels = group.querySelectorAll('span');
      const stacked = Array.from(labels).some((label) => label.scrollWidth > label.clientWidth);
      group.toggleAttribute('data-stacked', stacked);
    };
    updateLayout();

    // Stacking changes the observed height. Apply resize updates outside the observer cycle.
    let frame: number;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(updateLayout);
    });
    observer.observe(group);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [options, t]);

  return (
    <div className="settings-menu__section">
      {description ? <SettingLabel title={title} description={description} /> : <span>{title}</span>}
      <div ref={choices} className="settings-menu__choices" data-variant={variant} role="radiogroup" aria-label={groupLabel}>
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
            <span>{t(option.labelKey)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
