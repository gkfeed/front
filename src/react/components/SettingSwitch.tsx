import { useId } from 'react';
import { InfoIcon } from './Icons';

export function SettingLabel({ title, description }: { title: string; description: string }) {
  const id = useId();
  return (
    <span className="setting-label">
      {title}
      <button type="button" aria-label={title} popoverTarget={id}>
        <InfoIcon />
      </button>
      <span id={id} popover="auto">{description}</span>
    </span>
  );
}

export function SettingSwitch({ title, description, value, onSelect }: {
  title: string;
  description: string;
  value: boolean;
  onSelect: (value: boolean) => void;
}) {
  return (
    <div className="settings-row">
      <SettingLabel title={title} description={description} />
      <input type="checkbox" role="switch" aria-label={title} checked={value}
        onChange={(event) => onSelect(event.target.checked)} />
    </div>
  );
}
