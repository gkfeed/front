import { useRef, useState, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';

import type { YoutubeTimecode } from '../../../../shared/youtubeContracts';
import { formatVideoTime } from './formatVideoTime';
import { getYoutubeChapters } from './youtubeChapters';

export function YoutubeSeekBar({ currentTime, duration, onSeek, onTogglePlayback, timecodes }: {
  currentTime: number;
  duration: number;
  onSeek: (seconds: number) => void;
  onTogglePlayback: () => void;
  timecodes: YoutubeTimecode[];
}) {
  const { t } = useTranslation();
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [dragTime, setDragTime] = useState<number | null>(null);
  const isDraggingRef = useRef(false);
  const chapters = getYoutubeChapters(timecodes, duration);
  const position = Math.min(dragTime ?? currentTime, duration);
  const tooltipTime = dragTime ?? hoverTime;
  const tooltipTitle = tooltipTime === null
    ? null
    : chapters.filter(({ start }) => start <= tooltipTime).at(-1)?.title;

  const updateHover = (event: PointerEvent<HTMLElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    if (width > 0) setHoverTime(Math.min(1, Math.max(0, (event.clientX - left) / width)) * duration);
  };
  // A drag seeks once, on release, so the video does not buffer every position on the way.
  const finishDrag = (shouldSeek: boolean) => {
    isDraggingRef.current = false;
    if (shouldSeek && dragTime !== null) onSeek(dragTime);
    setDragTime(null);
    setHoverTime(null);
  };

  return (
    <div
      className="youtube-controls__seek"
      onPointerMove={updateHover}
      onPointerLeave={() => setHoverTime(null)}
    >
      {tooltipTime !== null && duration > 0 ? (
        <div className="youtube-controls__tooltip-track" aria-hidden="true">
          <span style={{ flexGrow: tooltipTime }} />
          <div className="youtube-controls__tooltip">
            {tooltipTitle ? <span>{tooltipTitle}</span> : null}
            <time>{formatVideoTime(tooltipTime)}</time>
          </div>
          <span style={{ flexGrow: duration - tooltipTime }} />
        </div>
      ) : null}
      <div className="youtube-controls__chapters" aria-hidden="true">
        {chapters.map(({ start, end }) => {
          const length = end - start;
          const filled = length > 0 ? Math.min(1, Math.max(0, (position - start) / length)) : 0;
          return (
            <span key={`${start}-${end}`} style={{ flexGrow: length }}>
              <span style={{ width: `${filled * 100}%` }} />
            </span>
          );
        })}
      </div>
      <input
        type="range"
        min={0}
        max={duration}
        step="any"
        value={position}
        disabled={duration <= 0}
        aria-label={t('youtubeControls.seek')}
        aria-valuetext={t('youtubeControls.position', {
          position: formatVideoTime(position),
          duration: formatVideoTime(duration),
        })}
        onPointerDown={() => { isDraggingRef.current = true; }}
        onPointerUp={() => finishDrag(true)}
        onPointerCancel={() => finishDrag(false)}
        onChange={(event) => {
          const seconds = event.currentTarget.valueAsNumber;
          if (isDraggingRef.current) setDragTime(seconds);
          else onSeek(seconds);
        }}
        onKeyDown={(event) => {
          if (event.key !== ' ') return;
          event.preventDefault();
          onTogglePlayback();
        }}
      />
    </div>
  );
}
