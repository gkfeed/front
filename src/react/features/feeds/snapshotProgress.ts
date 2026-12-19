import type { FeedItem } from '../../types';

/**
 * The transport owns its growing buffer. Publish stable copies for React only
 * when the collection grows substantially, so total copying stays linear.
 * Always surface the tail before waiting for changes or reporting an error.
 */
export function createSnapshotProgress(publish: (items: FeedItem[]) => boolean | void) {
  let publishedSize = 0;
  let pending: readonly FeedItem[] | undefined;

  function flush() {
    if (!pending) return;
    const items = pending;
    pending = undefined;
    publishedSize = items.length;
    return publish(items.slice());
  }

  function observe(items: readonly FeedItem[]) {
    pending = items;
    // Keep the first page interactive. Small pages can arrive after filtering.
    if (publishedSize === 0 || items.length >= publishedSize * 1.5) return flush();
  }

  return { observe, flush };
}
