import { useTranslation } from 'react-i18next';

import type { TikTokComment } from '../../../../shared/tiktokContracts';
import { UserIcon } from '../Icons';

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
      <div id={commentsId} className="tiktok-comments__empty" role="status">
        <p>{t('comments.loading')}</p>
      </div>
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
        {comments.length === 0 ? <TikTokCommentsEmpty as="li" itemLink={itemLink} /> : null}
      </ol>
    );
  }

  if (loadFailed) {
    return (
      <div id={commentsId} className="tiktok-comments__empty" role="alert">
        <p>{t('comments.loadError')}</p>
        <button type="button" className="ui-button--secondary" onClick={onRetry}>{t('live.tryAgain')}</button>
      </div>
    );
  }

  return comments ? <TikTokCommentsEmpty id={commentsId} itemLink={itemLink} /> : null;
}

function TikTokAvatar({ className, url }: { className: string; url: string | null }) {
  return (
    <span className={className}>
      {url ? <img src={url} alt="" referrerPolicy="no-referrer" /> : <UserIcon />}
    </span>
  );
}

function TikTokCommentsEmpty({ as: Element = 'div', id, itemLink }: {
  as?: 'div' | 'li';
  id?: string;
  itemLink: string;
}) {
  const { t } = useTranslation();

  return (
    <Element id={id} className="tiktok-comments__empty">
      <p>{t('comments.none')}</p>
      <a href={itemLink} target="_blank" rel="noreferrer">
        {t('comments.viewOnTikTok')}&nbsp;<span aria-hidden="true">↗</span>
      </a>
    </Element>
  );
}

function renderDescription(description: string) {
  return description.split(/(#[\p{L}\p{N}_]+)/gu).map((part, index) => (
    part.startsWith('#')
      ? <strong className="tiktok-comments__hashtag" key={`${index}-${part}`}>{part}</strong>
      : part
  ));
}
