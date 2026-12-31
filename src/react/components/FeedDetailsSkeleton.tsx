import { SkeletonText } from './Skeleton';

/** Uses the markup of FeedDetails so that the loaded feed takes the same place. */
export function FeedDetailsSkeleton() {
  return (
    <>
      <div className="feed-details__card" aria-hidden="true">
        <header>
          <span className="feed-details__skeleton-icon ui-skeleton" />
          <div>
            <h1><SkeletonText width="170px" /></h1>
            <small><SkeletonText width="110px" /></small>
          </div>
        </header>
        <div className="feed-details__source">
          <small><SkeletonText width="90px" /></small>
          <SkeletonText width="70%" />
          <div className="feed-details__actions">
            <span className="feed-details__skeleton-button ui-skeleton" />
            <span className="feed-details__skeleton-button ui-skeleton" />
          </div>
        </div>
      </div>
      <span className="feed-details__skeleton-button ui-skeleton" aria-hidden="true" />
    </>
  );
}
