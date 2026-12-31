import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

import { isFeedNoticeLink } from '../domain/feedItemUrls';
import { getFullscreenElement } from '../platform/readerFullscreen';
import { useInboxPreferences } from '../state/inboxPreferencesContext';
import type { FeedItem } from '../types';
import { ShareIcon } from './Icons';
import { ShareItemDialog } from './ShareItemDialog';

export function ShareItemButton({ item, compact = false }: { item: FeedItem; compact?: boolean }) {
  const { t } = useTranslation();
  const { isInboxEnabled } = useInboxPreferences();
  const [isOpen, setIsOpen] = useState(false);

  if (!isInboxEnabled || isFeedNoticeLink(item.link)) return null;

  return (
    <>
      <button
        type="button"
        className={compact ? 'reader__mobile-share' : 'reader__share'}
        aria-label={t('share.open')}
        aria-haspopup="dialog"
        onClick={() => setIsOpen(true)}
      >
        <ShareIcon />
        {compact ? null : <span aria-hidden="true">{t('share.button')}</span>}
      </button>
      {/* Native fullscreen paints only the fullscreen element and its descendants. */}
      {isOpen ? createPortal(
        <ShareItemDialog item={item} onClose={() => setIsOpen(false)} />,
        getFullscreenElement() ?? document.body,
      ) : null}
    </>
  );
}
