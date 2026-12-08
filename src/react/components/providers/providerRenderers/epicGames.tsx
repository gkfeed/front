import { useTranslation } from 'react-i18next';

export function EpicGiveawayCopy({ url, title, description }: {
  url: string;
  title: string;
  description: string | null;
}) {
  const { t, i18n } = useTranslation();
  const period = readGiveawayPeriod(description);
  return (
    <div className="reader-card__copy reader-card__copy--epic">
      <div className="reader-card__epic-header">
        <h2 className="reader-card__title">{title}</h2>
        <a
          className="reader-card__epic-store"
          href={url}
          target="_blank"
          rel="noreferrer"
          aria-label={t('reader.openEpicStore')}
          title={t('reader.openEpicStore')}
        >
          <img src="/epic-games-store-logo.svg" alt="" width="68" height="24" />
        </a>
      </div>
      {period ? (
        <dl className="reader-card__epic-period">
          <GiveawayDate label={t('reader.epicGiveawayStart')} date={period.start} language={i18n.resolvedLanguage} />
          <GiveawayDate label={t('reader.epicGiveawayEnd')} date={period.end} language={i18n.resolvedLanguage} />
        </dl>
      ) : null}
    </div>
  );
}

function GiveawayDate({ label, date, language }: { label: string; date: Date; language?: string }) {
  const day = new Intl.DateTimeFormat(language, { dateStyle: 'medium' }).format(date);
  const clock = new Intl.DateTimeFormat(language, { timeStyle: 'short' }).format(date);
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        <time dateTime={date.toISOString()}>
          <strong>{day}</strong>{' '}
          <span>{clock}</span>
        </time>
      </dd>
    </div>
  );
}

function readGiveawayPeriod(description: string | null) {
  const match = description?.match(/^Free from (\S+) until (\S+)$/);
  if (!match) return null;
  const start = Date.parse(match[1]);
  const end = Date.parse(match[2]);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end) return null;
  return { start: new Date(start), end: new Date(end) };
}
