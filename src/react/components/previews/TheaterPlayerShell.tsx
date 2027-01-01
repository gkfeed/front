import type { ReactNode, RefObject } from 'react';
import { useTranslation } from 'react-i18next';

import { CollapseIcon, ExpandIcon } from '../Icons';

type TheaterPlayerShellProps = {
  children: ReactNode;
  isTheaterOpen: boolean;
  onToggleTheater: () => void;
  shellRef: RefObject<HTMLDivElement | null>;
  title: string;
  toolbar?: ReactNode;
  aside?: ReactNode;
};

export function TheaterPlayerShell({
  children,
  isTheaterOpen,
  onToggleTheater,
  shellRef,
  title,
  toolbar,
  aside,
}: TheaterPlayerShellProps) {
  const { t } = useTranslation();

  return (
    <div
      ref={shellRef}
      className={`reader-card__player-shell${isTheaterOpen ? ' reader-card__player-shell--theater' : ''}`}
      role={isTheaterOpen ? 'dialog' : undefined}
      aria-modal={isTheaterOpen ? 'true' : undefined}
      aria-label={isTheaterOpen ? title : undefined}
    >
      <div className="reader-card__player-stage">
        <div className="reader-card__player-toolbar">
          {toolbar}
          <PlayerToggle
            kind="theater"
            label={isTheaterOpen ? t('preview.exitTheater') : t('preview.enterTheater')}
            isPressed={isTheaterOpen}
            onClick={onToggleTheater}
            icon={isTheaterOpen ? <CollapseIcon /> : <ExpandIcon />}
          >
            {isTheaterOpen ? (
              <>
                <span className="reader-card__exit-theater-short">{t('preview.exitTheaterShort')}</span>
                <span className="reader-card__exit-theater-full">{t('preview.exitTheater')}</span>
              </>
            ) : <span className="reader-card__enter-theater-label">{t('preview.theater')}</span>}
          </PlayerToggle>
        </div>
        <div className={`reader-card__player-content${aside ? ' reader-card__player-content--with-aside' : ''}`}>
          <div className="reader-card__preview reader-card__preview--player">
            {children}
          </div>
          {aside}
        </div>
      </div>
    </div>
  );
}

export function PlayerToggle({ kind, label, isPressed, controls, onClick, icon, children }: {
  kind: 'theater' | 'speed' | 'comments' | 'timecodes' | 'youtube-controls';
  label: string;
  isPressed: boolean;
  controls?: string;
  onClick: () => void;
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={`reader-card__${kind}-toggle`}
      aria-label={label}
      aria-pressed={isPressed}
      aria-controls={controls}
      onClick={onClick}
    >
      {icon}
      {children}
    </button>
  );
}

export function PlayerSpeedToggle({ isDoubleSpeed, onClick }: { isDoubleSpeed: boolean; onClick: () => void }) {
  const { t } = useTranslation();
  const speed = isDoubleSpeed ? '2x' : '1x';
  return (
    <PlayerToggle kind="speed" label={t('preview.playbackSpeed', { speed })} isPressed={isDoubleSpeed} onClick={onClick}>
      {speed}
    </PlayerToggle>
  );
}
