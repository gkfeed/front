import { useTranslation } from 'react-i18next';

import type { HltvMatchSnapshot } from '../../../../shared/previewContracts';
import { useMatchCountdown } from './useMatchCountdown';

export function HltvImageScore({ score }: { score: NonNullable<HltvMatchSnapshot['score']> }) {
  return (
    <span className="reader-card__hltv-image-score" aria-hidden="true">
      {score[0]} : {score[1]}
    </span>
  );
}

export function HltvCountdown({ startsAt }: { startsAt: string }) {
  const { i18n } = useTranslation();
  const countdown = useMatchCountdown(startsAt);
  if (!countdown) return null;

  return (
    <time
      className="reader-card__hltv-countdown"
      dateTime={startsAt}
      title={new Date(startsAt).toLocaleString(i18n.language)}
      aria-live="polite"
    >
      {countdown}
    </time>
  );
}
