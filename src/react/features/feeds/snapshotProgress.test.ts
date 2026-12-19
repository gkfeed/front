import { describe, expect, it, vi } from 'vitest';

import type { FeedItem } from '../../types';
import { createSnapshotProgress } from './snapshotProgress';

function item(id: number): FeedItem {
  return { id, feedId: 1, title: '', text: '', link: 'https://example.com' };
}

describe('Reader snapshot progress', () => {
  it('publishes the first ten immediately and bounds total projection work for 50,000 items', () => {
    const snapshots: FeedItem[][] = [];
    const progress = createSnapshotProgress((items) => { snapshots.push(items); });
    const buffer = Array.from({ length: 10 }, (_, index) => item(index));
    progress.observe(buffer);
    expect(snapshots[0]).toHaveLength(10);
    while (buffer.length < 50_000) {
      const offset = buffer.length;
      const count = Math.min(100, 50_000 - offset);
      for (let i = 0; i < count; i++) buffer.push(item(offset + i));
      progress.observe(buffer);
    }
    progress.flush();

    expect(snapshots[0]).toHaveLength(10);
    expect(snapshots.at(-1)).toEqual(buffer);
    expect(snapshots.reduce((sum, items) => sum + items.length, 0)).toBeLessThan(4 * buffer.length);
  });

  it('flushes a pending tail once even when the next page fails', () => {
    const publish = vi.fn();
    const progress = createSnapshotProgress(publish);
    const first = [item(1), item(2), item(3)];
    progress.observe(first);
    progress.observe([...first, item(4)]);
    expect(publish).toHaveBeenCalledOnce();
    progress.flush();
    progress.flush();
    expect(publish).toHaveBeenCalledTimes(2);
    expect(publish).toHaveBeenLastCalledWith([...first, item(4)]);
  });
});
