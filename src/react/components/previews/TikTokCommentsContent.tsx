import { useTranslation } from 'react-i18next';

import type { TikTokComment } from '../../../../shared/tiktokContracts';
import { UserIcon } from '../Icons';
import { SkeletonText } from '../Skeleton';
import { CommentsEmpty, CommentsError } from './CommentsState';

export function TikTokCommentsContent({
  comments,
  creator,
  description,
  isLoading,
  loadFailed,
  commentsId,
  itemLink,
  onRetry,
}: {
  comments: TikTokComment[] | null;
  creator: { name: string; avatarUrl: string | null } | null;
  description: string | null;
  isLoading: boolean;
  loadFailed: boolean;
  commentsId: string;
  itemLink: string;
  onRetry: () => void;
}) {
  const { t } = useTranslation();

  if (isLoading) {
    return (
      <>
        <p id={commentsId} className="sr-only" role="status">{t('comments.loading')}</p>
        <TikTokCommentsSkeleton />
      </>
    );
  }

  if (comments && (comments.length > 0 || description)) {
    return (
      <ol id={commentsId} className="tiktok-comments__list">
        {description ? (
          <li className="tiktok-comments__comment tiktok-comments__description">
            {creator ? (
              <div className="tiktok-comments__creator">
                <TikTokAvatar className="tiktok-comments__creator-avatar" url={creator.avatarUrl} />
                <strong>{creator.name}</strong>
              </div>
            ) : null}
            <p>{renderDescription(description)}</p>
          </li>
        ) : null}
        {comments.map((comment, index) => (
          <li className="tiktok-comments__comment" key={`${index}-${comment.text}`}>
            <div className="tiktok-comments__identity">
              <TikTokAvatar className="tiktok-comments__avatar" url={comment.avatarUrl} />
              <span className="tiktok-comments__author">
                <strong>{comment.author}</strong>
                {comment.username ? <small>@{comment.username}</small> : null}
              </span>
            </div>
            <p>{comment.text}</p>
          </li>
        ))}
        {comments.length === 0 ? (
          <CommentsEmpty as="li" link={itemLink} linkLabel={t('comments.openOnTikTok')} />
        ) : null}
      </ol>
    );
  }

  if (loadFailed) return <CommentsError id={commentsId} onRetry={onRetry} />;

  return comments ? <CommentsEmpty id={commentsId} link={itemLink} linkLabel={t('comments.openOnTikTok')} /> : null;
}

/** Has enough cards to fill the tallest panel, which cuts off the rest. */
function TikTokCommentsSkeleton() {
  return (
    <div className="tiktok-comments__list tiktok-comments__list--loading" aria-hidden="true">
      {Array.from({ length: 10 }, (_, index) => (
        <div key={index} className="tiktok-comments__comment">
          <div className="tiktok-comments__identity">
            <span className="ui-skeleton ui-skeleton--avatar" />
            <strong><SkeletonText width="120px" /></strong>
          </div>
          <p>
            <SkeletonText width="96%" />
            <SkeletonText width={['64%', '82%', '48%'][index % 3]!} />
          </p>
        </div>
      ))}
    </div>
  );
}

function TikTokAvatar({ className, url }: { className: string; url: string | null }) {
  return (
    <span className={className}>
      {url ? <img src={url} alt="" referrerPolicy="no-referrer" /> : <UserIcon />}
    </span>
  );
}

function renderDescription(description: string) {
  return description.split(/(#[\p{L}\p{N}_]+)/gu).map((part, index) => (
    part.startsWith('#')
      ? <strong className="tiktok-comments__hashtag" key={`${index}-${part}`}>{part}</strong>
      : part
  ));
}
