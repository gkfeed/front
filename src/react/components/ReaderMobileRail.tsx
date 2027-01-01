import { useTranslation } from 'react-i18next';

import { ReviewDecisionButtons, type ReviewActionProps } from './ReaderReviewActions';
import type { FeedItem } from '../types';
import { CopyLinkButton } from './CopyLinkButton';
import { CommentsIcon } from './Icons';
import { ShareItemButton } from './ShareItemButton';
import { useTikTokCommentsPreference } from '../hooks/useTikTokCommentsPreference';

export function ReaderMobileRail({
  item,
  isDeleting,
  onKeep,
  onDelete,
  copyLink,
}: ReviewActionProps & { item: FeedItem; copyLink?: string }) {
  const { t } = useTranslation();
  const [commentsExpanded, setCommentsExpanded] = useTikTokCommentsPreference();

  return (
    <aside className="reader__mobile-rail" aria-label={t('reader.reviewControls')}>
      <div className="reader__mobile-decisions">
        {copyLink ? (
          <>
            <CopyLinkButton url={copyLink} className="reader__mobile-copy-link" compact />
            <button type="button" className="reader__mobile-comments"
              aria-label={t(commentsExpanded ? 'comments.hide' : 'comments.show')}
              aria-expanded={commentsExpanded}
              onClick={() => setCommentsExpanded(!commentsExpanded)}>
              <CommentsIcon size={22} strokeWidth={1.8} />
            </button>
          </>
        ) : null}
        <ShareItemButton compact item={item} />
        <ReviewDecisionButtons compact isDeleting={isDeleting} onKeep={onKeep} onDelete={onDelete} />
      </div>
    </aside>
  );
}
