import { useTranslation } from 'react-i18next';

import { useYoutubeResource } from '../../hooks/useYoutubeResource';
import { useFeatureUseCases } from '../../state/featureUseCasesContext';
import { HeartIcon, UserIcon } from '../Icons';
import { SkeletonText } from '../Skeleton';
import { CommentsEmpty, CommentsError } from './CommentsState';

export function YoutubeComments({ videoId }: { videoId: string }) {
  const { t } = useTranslation();
  const { preview } = useFeatureUseCases();
  const { status, result, retry } = useYoutubeResource(videoId, true, preview.loadYoutubeComments);
  const comments = result?.comments;

  return (
    // StateMessage moves focus here while a retry runs.
    <aside id={`youtube-comments-${videoId}`} className="youtube-comments" aria-label={t('youtubeComments.title')} tabIndex={-1}>
      {status === 'loading' ? (
        <>
          <p className="sr-only" role="status">{t('youtubeComments.loading')}</p>
          <YoutubeCommentsSkeleton />
        </>
      ) : null}
      {status === 'error' ? <CommentsError onRetry={retry} /> : null}
      {comments?.length === 0 ? (
        <CommentsEmpty
          link={`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}#comments`}
          linkLabel={t('comments.openOnYoutube')}
        />
      ) : null}
      {comments && comments.length > 0 ? (
        <ol className="youtube-comments__list">
          {comments.map((comment) => (
            <li key={comment.id} className="youtube-comments__comment">
              <span className="youtube-comments__avatar">
                {comment.avatarUrl ? <img src={comment.avatarUrl} alt="" referrerPolicy="no-referrer" /> : <UserIcon />}
              </span>
              <div>
                <strong>{comment.author}</strong>
                {comment.publishedTime ? <small>{comment.publishedTime}</small> : null}
                <p>{comment.text}</p>
                {comment.likeCount ? (
                  <small className="youtube-comments__likes">
                    <HeartIcon filled size={13} />
                    <span className="sr-only">{t('youtubeComments.likes')}</span> {comment.likeCount}
                  </small>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      ) : null}
    </aside>
  );
}

/** Has enough rows to fill the tallest panel, which cuts off the rest. */
function YoutubeCommentsSkeleton() {
  return (
    <div className="youtube-comments__list youtube-comments__list--loading" aria-hidden="true">
      {Array.from({ length: 16 }, (_, index) => (
        <div key={index} className="youtube-comments__comment">
          <span className="ui-skeleton ui-skeleton--avatar" />
          <div>
            <strong><SkeletonText width="38%" /></strong>
            <p>
              <SkeletonText width="96%" />
              <SkeletonText width={['64%', '82%', '48%'][index % 3]!} />
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}
