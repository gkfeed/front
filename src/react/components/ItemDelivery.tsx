import { useTranslation } from 'react-i18next';

import '../../styles/item-delivery.css';
import type { ItemDelivery as Delivery } from '../types';
import { getFeedTypeIcon } from './feedIcons';
import { INBOX_FEED } from '../domain/inbox';

/** Who shared an Inbox item, and why. Rendered beside the card so every provider layout stays intact. */
export function ItemDelivery({ delivery }: { delivery: Delivery }) {
  const { t, i18n } = useTranslation();

  return (
    <div className="item-delivery" role="group" aria-label={t('share.delivery')}>
      <svg className="item-delivery__icon" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
        <path d={getFeedTypeIcon(INBOX_FEED.type).path} fill="currentColor" />
      </svg>
      <strong className="item-delivery__sender">{t('share.from', { id: delivery.senderUserId })}</strong>
      <time className="item-delivery__date" dateTime={delivery.createdAt}>
        {new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'medium' })
          .format(new Date(delivery.createdAt))}
      </time>
      {delivery.note ? <p className="item-delivery__note">{delivery.note}</p> : null}
    </div>
  );
}
