import { describe, expect, it } from 'vitest';

import type { FeedItem } from '../types';
import {
  createReviewSessionState,
  getActiveReviewIds,
  reviewSessionReducer,
  type ReviewPresentation,
  type ReviewProgress,
  type ReviewSessionState,
} from './reviewSession';

const presentation: ReviewPresentation = {
  itemOrder: 'desc',
  nsfwMode: 'show',
  hideTikTokItems: false,
  feedPriorities: {},
};

describe('review session', () => {
  it('finds a same-source card beyond 3,000 intervening cards on quick Delete', () => {
    const items = [item(4000), ...Array.from({ length: 3000 }, (_, i) => item(3999 - i)),
      { ...item(1), feedId: 4000 }];
    const state = reviewSessionReducer(startSession(null), { type: 'snapshotChanged', items, isComplete: true });
    const next = reviewSessionReducer(state, { type: 'delete', id: 4000, title: 'First', quick: true });
    expect(next.currentItem?.id).toBe(1);
    expect(getActiveReviewIds(next)).toHaveLength(3001);
  });

  it('promotes urgent items in a saved 3,000-item queue while preserving the current card and kept decisions', () => {
    const ordinaryIds = Array.from({ length: 3000 }, (_, index) => 4000 - index);
    let state = reviewSessionReducer(createReviewSessionState({
      ...presentation,
      feedPriorities: { 1: 99, 2: -99 },
      priorityItemIds: new Set([10, 9, 8]),
      interleaveFeeds: true,
    }), {
      type: 'sessionChanged', storageKey: 'reader', restoredItemOrder: 'desc',
      restoredProgress: {
        pendingIds: [...ordinaryIds, 10, 9], revisitIds: [8], keptItemIds: new Set([8]),
      },
    });
    state = reviewSessionReducer(state, {
      type: 'snapshotChanged', isComplete: true,
      items: [
        ...ordinaryIds.map((id) => ({ ...item(id), feedId: 1 })),
        ...[10, 9, 8].map((id) => ({ ...item(id), feedId: 2 })),
      ],
    });

    expect(getActiveReviewIds(state).slice(0, 4)).toEqual([4000, 10, 9, 3999]);
    state = reviewSessionReducer(state, { type: 'keep', id: 4000 });
    expect(state.currentItem?.id).toBe(10);
    state = reviewSessionReducer(state, { type: 'keep', id: 10 });
    expect(state.currentItem?.id).toBe(9);
    state = reviewSessionReducer(state, { type: 'delete', id: 9, title: 'Item 9' });
    expect(state.currentItem?.id).toBe(3999);
    expect(state.progress.keptItemIds).toEqual(new Set([8, 4000, 10]));
    expect(state.progress.revisitIds).toEqual([8, 4000, 10]);
  });

  it('finishes the active urgent source across score changes and refreshed snapshots', () => {
    const urgentPresentation = { ...presentation, interleaveFeeds: true, priorityItemIds: new Set([5, 4, 3, 2]) };
    let state = reviewSessionReducer(createReviewSessionState(urgentPresentation), {
      type: 'snapshotChanged', isComplete: true,
      items: [
        { ...item(5), feedId: 1 }, { ...item(4), feedId: 2 },
        { ...item(3), feedId: 1 }, { ...item(2), feedId: 2 },
        { ...item(1), feedId: 1 },
      ],
    });
    expect(getActiveReviewIds(state)).toEqual([5, 3, 4, 2, 1]);
    state = reviewSessionReducer(state, {
      type: 'presentationChanged', presentation: { ...urgentPresentation, feedPriorities: { 2: 0.3 } },
    });
    expect(getActiveReviewIds(state)).toEqual([5, 3, 4, 2, 1]);
    state = reviewSessionReducer(state, { type: 'snapshotChanged', isComplete: true, items: state.snapshot });
    expect(getActiveReviewIds(state)).toEqual([5, 3, 4, 2, 1]);
    state = reviewSessionReducer(state, { type: 'delete', id: 5, title: 'Story', quick: true });
    expect(state.currentItem?.id).toBe(3);
    state = reviewSessionReducer(state, { type: 'keep', id: 3 });
    expect(state.currentItem?.id).toBe(4);
  });

  it('reorders saved queues after the order changes outside Reader without losing kept decisions', () => {
    let state = reviewSessionReducer(createReviewSessionState({ ...presentation, itemOrder: 'asc' }), {
      type: 'sessionChanged',
      storageKey: 'reader',
      restoredItemOrder: 'desc',
      restoredProgress: { pendingIds: [3, 2], revisitIds: [1], keptItemIds: new Set([1]) },
    });
    state = snapshot(state, [3, 2], false);
    expect(state.currentItem).toBeUndefined();
    state = snapshot(state, [3, 2, 1], true);

    expect(getActiveReviewIds(state)).toEqual([2, 3]);
    expect(state.currentItem?.id).toBe(2);
    expect(state.progress.revisitIds).toEqual([1]);
    expect(state.progress.keptItemIds).toEqual(new Set([1]));

    state = snapshot(state, [4, 3, 2, 1], true);
    expect(getActiveReviewIds(state)).toEqual([2, 3, 4]);
  });

  it('keeps the saved current card when reopening with the same order', () => {
    let state = reviewSessionReducer(createReviewSessionState(presentation), {
      type: 'sessionChanged',
      storageKey: 'reader',
      restoredItemOrder: 'desc',
      restoredProgress: { pendingIds: [2, 3], revisitIds: [1], keptItemIds: new Set([1]) },
    });
    state = snapshot(state, [3, 2, 1], true);
    expect(getActiveReviewIds(state)).toEqual([2, 3]);
  });

  it('keeps every episode of a feed and revisits only the episode chosen by the user', () => {
    let state = reviewSessionReducer(startSession(null), {
      type: 'snapshotChanged', isComplete: true,
      items: [item(5), { ...item(4), feedId: 5 }, item(3), { ...item(2), feedId: 5 }, item(1)],
    });
    state = reviewSessionReducer(state, { type: 'keepFeed', id: 5, feedId: 5 });
    expect(state.progress).toEqual({
      pendingIds: [3, 1], revisitIds: [5], keptItemIds: new Set([5, 4, 2]), keptFeedIds: new Set([5]),
    });
    state = reviewSessionReducer(state, { type: 'remove', id: 3 });
    state = reviewSessionReducer(state, { type: 'keep', id: 1 });
    expect(getActiveReviewIds(state)).toEqual([5, 1]);
    state = reviewSessionReducer(state, {
      type: 'presentationChanged', presentation: { ...presentation, itemOrder: 'asc', interleaveFeeds: true },
    });
    expect(getActiveReviewIds(state)).toEqual([1, 5]);
    expect(state.progress.keptFeedIds).toEqual(new Set([5]));
    state = reviewSessionReducer(state, { type: 'keep', id: 1 });
    state = reviewSessionReducer(state, { type: 'keepFeed', id: 5, feedId: 5 });
    expect(getActiveReviewIds(state)).toEqual([]);
    expect(state.progress.keptItemIds).toEqual(new Set([5, 4, 2, 1]));

    state = reviewSessionReducer(state, { type: 'reset' });
    expect(getActiveReviewIds(state)).toEqual([1, 2, 3, 4, 5]);
    expect(state.progress.keptFeedIds).toBeUndefined();
  });

  it('keeps later partial and completed episodes without replacing a missing revisit episode', () => {
    let state = snapshot(startSession(null), [5, 3], false);
    state = reviewSessionReducer(state, { type: 'keepFeed', id: 5, feedId: 5 });
    state = reviewSessionReducer(state, {
      type: 'snapshotChanged', isComplete: false,
      items: [{ ...item(6), feedId: 5 }, item(5), item(3)],
    });
    expect(state.progress.keptItemIds).toEqual(new Set([5, 6]));
    expect(state.progress.revisitIds).toEqual([5]);
    expect(getActiveReviewIds(state)).toEqual([3]);

    state = reviewSessionReducer(state, {
      type: 'snapshotChanged', isComplete: true,
      items: [{ ...item(7), feedId: 5 }, { ...item(6), feedId: 5 }, item(3)],
    });
    expect(state.progress.keptItemIds).toEqual(new Set([6, 7]));
    expect(state.progress.revisitIds).toEqual([]);
    expect(getActiveReviewIds(state)).toEqual([3]);
  });

  it('keeps the active revisit in its queue across an unchanged refresh', () => {
    let state = snapshot(startSession(null), [1], true);
    state = reviewSessionReducer(state, { type: 'keep', id: 1 });

    state = snapshot(state, [1], true);

    expect(state.progress.pendingIds).toEqual([]);
    expect(state.progress.revisitIds).toEqual([1]);
    expect(getActiveReviewIds(state)).toEqual([1]);

    state = reviewSessionReducer(state, { type: 'keep', id: 1 });
    expect(getActiveReviewIds(state)).toEqual([]);
  });

  it('preserves revisits when a refresh adds new pending cards', () => {
    let state = snapshot(startSession(null), [2, 1], true);
    state = reviewSessionReducer(state, { type: 'keep', id: 2 });
    state = reviewSessionReducer(state, { type: 'keep', id: 1 });

    state = snapshot(state, [3, 2, 1], true);

    expect(state.progress).toEqual({
      pendingIds: [3], revisitIds: [2, 1], keptItemIds: new Set([2, 1]),
    });
    expect(getActiveReviewIds(state)).toEqual([2, 3]);
    state = reviewSessionReducer(state, { type: 'keep', id: 2 });
    expect(getActiveReviewIds(state)).toEqual([3]);
    state = reviewSessionReducer(state, { type: 'delete', id: 3, title: 'Item 3' });
    expect(getActiveReviewIds(state)).toEqual([1]);
  });

  it('retains a current card removed by a completed snapshot until the user acts', () => {
    let state = snapshot(startSession(null), [2, 1], true);
    const currentItem = state.currentItem;
    state = snapshot(state, [3, 1], true);

    expect(state.currentItem).toBe(currentItem);
    expect(state.items?.map(({ id }) => id)).toEqual([3, 1]);
    expect(getActiveReviewIds(state)).toEqual([2, 3, 1]);
    state = reviewSessionReducer(state, { type: 'delete', id: 2, title: 'Item 2' });
    expect(state.deletions[0].itemId).toBe(2);
    expect(getActiveReviewIds(state)).toEqual([3, 1]);
  });

  it('retains the rendered card data while newer versions update the snapshot', () => {
    let state = snapshot(startSession(null), [2, 1], false);
    const currentItem = state.currentItem;
    const updated = { ...item(2), link: 'https://example.com/replaced', title: 'Updated item' };
    for (const isComplete of [false, true]) {
      state = reviewSessionReducer(state, {
        type: 'snapshotChanged', items: [item(3), updated, item(1)], isComplete,
      });
      expect(state.currentItem).toBe(currentItem);
      expect(state.snapshot?.find(({ id }) => id === 2)).toEqual(updated);
    }
    state = reviewSessionReducer(state, { type: 'keep', id: 2 });
    expect(state.currentItem?.id).toBe(3);
  });

  it('keeps a removed and reappearing current card in only one queue', () => {
    let state = snapshot(startSession(null), [2, 1], true);
    const currentItem = state.currentItem;
    state = snapshot(state, [3, 1], true);
    state = snapshot(state, [3, 2, 1], true);

    expect(state.currentItem).toBe(currentItem);
    expect(state.progress.pendingIds).toEqual([2, 3, 1]);
    expect(state.progress.revisitIds).toEqual([]);
    state = reviewSessionReducer(state, { type: 'keep', id: 2 });
    expect(state.currentItem?.id).toBe(3);
    expect(state.progress.revisitIds).toEqual([2]);
  });

  it('pins the visible card instead of an earlier hidden or unloaded queue entry', () => {
    let state = startSession({ pendingIds: [5, 4, 3], revisitIds: [], keptItemIds: new Set() });
    state = reviewSessionReducer(state, {
      type: 'presentationChanged', presentation: { ...presentation, nsfwMode: 'hide' },
    });
    const hidden = item(4, 'https://pornhub.com/video');
    state = reviewSessionReducer(state, {
      type: 'snapshotChanged', items: [hidden, item(3)], isComplete: false,
    });
    expect(state.currentItem?.id).toBe(3);
    state = reviewSessionReducer(state, {
      type: 'snapshotChanged', items: [item(6), item(5), hidden, item(3)], isComplete: true,
    });
    expect(getActiveReviewIds(state)).toEqual([3, 6, 5]);
  });

  it.each([
    { feedPriorities: { 1: 10 } },
    { priorityItemIds: new Set([1]) },
  ])('updates priorities for upcoming cards without replacing the current card: %o', (priorities) => {
    let state = snapshot(startSession(null), [3, 2, 1], true);
    const currentItem = state.currentItem;
    state = reviewSessionReducer(state, {
      type: 'presentationChanged',
      presentation: { ...presentation, ...priorities, interleaveFeeds: true },
    });
    expect(state.currentItem).toBe(currentItem);
    expect(getActiveReviewIds(state)).toEqual([3, 1, 2]);
    state = reviewSessionReducer(state, { type: 'keep', id: 3 });
    expect(getActiveReviewIds(state)).toEqual([1, 2]);
  });

  it('restores progress and waits for a completed reload before adding new cards', () => {
    let state = startSession({
      pendingIds: [3, 2],
      revisitIds: [1],
      keptItemIds: new Set([1]),
    });
    state = snapshot(state, [3, 2, 1], true);

    state = reviewSessionReducer(state, {
      type: 'snapshotChanged',
      items: undefined,
      isComplete: false,
    });
    state = snapshot(state, [5, 4, 3], false);

    expect(getActiveReviewIds(state)).toEqual([3, 2]);
    expect(state.progress).toEqual({
      pendingIds: [3, 2],
      revisitIds: [1],
      keptItemIds: new Set([1]),
    });

    state = snapshot(state, [5, 4, 3], true);

    expect(getActiveReviewIds(state)).toEqual([3, 5, 4]);
    expect(state.progress).toEqual({
      pendingIds: [3, 5, 4],
      revisitIds: [],
      keptItemIds: new Set(),
    });
  });

  it('keeps review decisions when a fresh snapshot adds cards', () => {
    let state = startSession(null);
    state = snapshot(state, [3, 2, 1], true);
    state = reviewSessionReducer(state, { type: 'keep', id: 3 });
    state = reviewSessionReducer(state, { type: 'remove', id: 2 });

    state = snapshot(state, [5, 4, 3, 2, 1], true);

    expect(state.progress).toEqual({
      pendingIds: [1, 5, 4, 2],
      revisitIds: [3],
      keptItemIds: new Set([3]),
    });
  });

  it('retains newly received partial cards when synchronization fails', () => {
    let state = startSession(null);
    state = snapshot(state, [3], false);
    state = reviewSessionReducer(state, { type: 'delete', id: 3, title: 'Item 3' });
    state = snapshot(state, [3, 2, 1], false);

    expect(getActiveReviewIds(state)).toEqual([2, 1]);

    state = reviewSessionReducer(state, { type: 'syncFailed' });

    expect(getActiveReviewIds(state)).toEqual([2, 1]);
    expect(state.progress).toEqual({
      pendingIds: [2, 1],
      revisitIds: [],
      keptItemIds: new Set(),
    });
    expect(state.isSyncComplete).toBe(false);
  });

  it('preserves unseen review decisions after a partial load fails and across a retry', () => {
    let state = startSession({
      pendingIds: [5, 4],
      revisitIds: [3],
      keptItemIds: new Set([3, 2, 1]),
    });
    state = snapshot(state, [6, 5], false);
    state = reviewSessionReducer(state, { type: 'syncFailed' });

    expect(getActiveReviewIds(state)).toEqual([5, 6]);
    expect(state.progressToPersist).toEqual({
      pendingIds: [5, 6, 4],
      revisitIds: [3],
      keptItemIds: new Set([3, 2, 1]),
    });

    // Reopening Reader restores the saved decisions before retrying the load.
    state = startSession(state.progressToPersist);
    state = snapshot(state, [6, 5, 4, 3, 2], true);

    expect(state.progress).toEqual({
      pendingIds: [5, 6, 4],
      revisitIds: [3],
      keptItemIds: new Set([3, 2]),
    });
  });

  it('reset restores every card from the current snapshot without loading data', () => {
    let state = startSession(null);
    state = snapshot(state, [3, 2, 1], true);
    const committedSnapshot = state.snapshot;
    state = reviewSessionReducer(state, { type: 'keep', id: 3 });
    state = reviewSessionReducer(state, { type: 'remove', id: 2 });

    state = reviewSessionReducer(state, { type: 'reset' });

    expect(state.snapshot).toBe(committedSnapshot);
    expect(getActiveReviewIds(state)).toEqual([3, 2, 1]);
    expect(state.progress).toEqual({
      pendingIds: [3, 2, 1],
      revisitIds: [],
      keptItemIds: new Set(),
    });
  });

  it('an order or priority change reorders only the remaining queues', () => {
    let state = startSession(null);
    state = snapshot(state, [4, 3, 2, 1], true);
    state = reviewSessionReducer(state, { type: 'remove', id: 4 });
    state = reviewSessionReducer(state, { type: 'keep', id: 3 });

    state = reviewSessionReducer(state, {
      type: 'presentationChanged',
      presentation: { ...presentation, itemOrder: 'asc' },
    });

    expect(state.progress).toEqual({
      pendingIds: [1, 2],
      revisitIds: [3],
      keptItemIds: new Set([3]),
    });
    expect(state.progress.pendingIds).not.toContain(4);

    state = reviewSessionReducer(state, {
      type: 'presentationChanged',
      presentation: { ...presentation, itemOrder: 'asc', feedPriorities: { 2: 1 } },
    });

    expect(state.progress.pendingIds).toEqual([2, 1]);
    expect(state.progress.revisitIds).toEqual([3]);
    expect(state.progress.keptItemIds).toEqual(new Set([3]));
  });

  it('projects visibility and deletion from the same committed snapshot', () => {
    let state = startSession(null);
    state = reviewSessionReducer(state, {
      type: 'presentationChanged',
      presentation: {
        ...presentation,
        nsfwMode: 'hide',
        hideTikTokItems: true,
      },
    });
    state = reviewSessionReducer(state, {
      type: 'snapshotChanged',
      isComplete: true,
      items: [
        item(4, 'https://www.tiktok.com/@creator/video/123'),
        item(3),
        item(2, 'https://pornhub.com/video'),
        item(1),
      ],
    });
    state = reviewSessionReducer(state, { type: 'delete', id: 3, title: 'Item 3' });

    expect(state.items?.map(({ id }) => id)).toEqual([1]);
    expect(state.reviewableIds).toEqual([4, 2, 1]);
    expect(getActiveReviewIds(state)).toEqual([1]);
  });

  it('owns optimistic deletion, one automatic retry, and recovery as one transaction', () => {
    let state = snapshot(startSession(null), [3, 2, 1], true);

    state = reviewSessionReducer(state, { type: 'delete', id: 3, title: 'Item 3' });
    const operationId = state.deletions[0].operationId;
    expect(getActiveReviewIds(state)).toEqual([2, 1]);
    expect(state.deletions[0]).toMatchObject({ attempt: 1, status: 'pending' });

    state = reviewSessionReducer(state, { type: 'deletionFailed', id: 3, operationId });
    expect(state.deletions[0]).toMatchObject({ attempt: 2, status: 'pending' });

    state = reviewSessionReducer(state, { type: 'deletionFailed', id: 3, operationId });
    expect(state.deletions[0]).toMatchObject({ attempt: 2, status: 'failed' });
    expect(getActiveReviewIds(state)).toEqual([2, 1]);

    state = reviewSessionReducer(state, { type: 'recoverDeletion', id: 3 });
    expect(state.deletions).toEqual([]);
    expect(getActiveReviewIds(state)).toEqual([3, 2, 1]);

    state = reviewSessionReducer(state, { type: 'delete', id: 3, title: 'Item 3' });
    expect(state.deletions[0]).toMatchObject({ attempt: 1, status: 'pending' });
    expect(state.deletions[0].operationId).not.toBe(operationId);
  });

  it('ignores a late deletion result after switching users and deleting the same item', () => {
    let state = snapshot(startSession(null), [2, 1], true);
    state = reviewSessionReducer(state, { type: 'delete', id: 2, title: 'Item 2' });
    const { operationId } = state.deletions[0];

    state = reviewSessionReducer(state, { type: 'sessionChanged', storageKey: 'other', restoredProgress: null });
    expect(state.currentItem).toBeUndefined();
    expect(state.deletions).toEqual([]);
    state = snapshot(state, [2], true);
    state = reviewSessionReducer(state, { type: 'delete', id: 2, title: 'Item 2' });

    const lateResult = reviewSessionReducer(state, { type: 'deletionSucceeded', id: 2, operationId });
    expect(lateResult.deletions[0].status).toBe('pending');
  });

  it('keeps separate final errors for concurrent deletions', () => {
    let state = snapshot(startSession(null), [3, 2, 1], true);
    state = reviewSessionReducer(state, { type: 'delete', id: 3, title: 'Item 3' });
    state = reviewSessionReducer(state, { type: 'delete', id: 2, title: 'Item 2' });

    for (const deletion of state.deletions) {
      state = reviewSessionReducer(state, {
        type: 'deletionFailed',
        id: deletion.itemId,
        operationId: deletion.operationId,
      });
      state = reviewSessionReducer(state, {
        type: 'deletionFailed',
        id: deletion.itemId,
        operationId: deletion.operationId,
      });
    }

    expect(state.deletions.map(({ itemId, status }) => [itemId, status])).toEqual([
      [3, 'failed'],
      [2, 'failed'],
    ]);
  });

  it('restores server-side cards after a completed reload clears final errors', () => {
    let state = snapshot(startSession(null), [3, 2, 1], true);
    state = reviewSessionReducer(state, { type: 'delete', id: 3, title: 'Item 3' });
    const { operationId } = state.deletions[0];
    state = reviewSessionReducer(state, { type: 'deletionFailed', id: 3, operationId });
    state = reviewSessionReducer(state, { type: 'deletionFailed', id: 3, operationId });

    state = snapshot(state, [3, 2, 1], true);

    expect(state.deletions).toEqual([]);
    expect(getActiveReviewIds(state)).toEqual([2, 3, 1]);
  });
});

function startSession(restoredProgress: ReviewProgress | null): ReviewSessionState {
  return reviewSessionReducer(createReviewSessionState(presentation), {
    type: 'sessionChanged',
    storageKey: 'reader',
    restoredProgress,
  });
}

function snapshot(
  state: ReviewSessionState,
  ids: number[],
  isComplete: boolean,
): ReviewSessionState {
  return reviewSessionReducer(state, {
    type: 'snapshotChanged',
    items: ids.map((id) => item(id)),
    isComplete,
  });
}

function item(id: number, link = `https://example.com/${id}`): FeedItem {
  return { id, feedId: id, link, title: `Item ${id}`, text: '' };
}
