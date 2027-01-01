import { useId } from 'react';
import { InfoIcon } from './Icons';

export function SettingLabel({ title, description }: { title: string; description: string }) {
  const id = useId();
  return (
    <span className="setting-label" ref={trackHelpPosition}>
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

// Native popovers stay in the top layer. Track the trigger even in browsers
// without CSS anchors and when scrolling changes which side has more room.
function trackHelpPosition(label: HTMLSpanElement | null) {
  if (!label) return;
  const button = label.querySelector('button')!;
  const help = label.querySelector<HTMLElement>('[popover]')!;
  const edge = 16;
  const gap = 8;

  function position() {
    const trigger = button.getBoundingClientRect();
    const { width, height } = help.getBoundingClientRect();
    const { clientWidth, clientHeight } = document.documentElement;
    const center = trigger.left + trigger.width / 2;
    const below = trigger.bottom + gap;
    const top = below + height <= clientHeight - edge ? below : trigger.top - gap - height;
    help.style.left = `${Math.max(edge, Math.min(center - width / 2, clientWidth - edge - width))}px`;
    help.style.top = `${Math.max(edge, Math.min(top, clientHeight - edge - height))}px`;
  }

  let observer: ResizeObserver | undefined;
  function stop() {
    observer?.disconnect();
    window.removeEventListener('scroll', position, true);
    window.removeEventListener('resize', position);
  }
  function toggle(event: ToggleEvent) {
    if (event.newState === 'closed') return stop();
    observer = new ResizeObserver(position);
    observer.observe(help);
    window.addEventListener('scroll', position, true);
    window.addEventListener('resize', position);
  }
  help.addEventListener('beforetoggle', toggle);
  return () => {
    help.removeEventListener('beforetoggle', toggle);
    stop();
  };
}
