import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { formatHltvCountdown } from './hltvPresentation';

/** Localized time left until a match, or null once it has started. */
export function useMatchCountdown(startsAt: string): string | null {
  const { t } = useTranslation();
  const start = Date.parse(startsAt);
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    setNow(Date.now());
    if (!Number.isFinite(start) || start <= Date.now()) return;
    const interval = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= start) window.clearInterval(interval);
    }, 1_000);
    return () => window.clearInterval(interval);
  }, [start]);

  const remaining = start - now;
  return remaining > 0 ? `${t('hltv.startsIn')} ${formatHltvCountdown(remaining, t('hltv.dayUnit'))}` : null;
}
