import {
  buildFeedItemCardPresentation,
  type FeedItemCardPresentation,
} from '../domain/feedItemCardPresentation';
import { useFeedItemCardResource } from '../hooks/useFeedItemCardResource';
import type { FeedItem } from '../types';

export type FeedItemCardModel = FeedItemCardPresentation & ReturnType<typeof useFeedItemCardResource>['asyncState'];

export function useFeedItemCardModel(item: FeedItem, eagerPreview = false): FeedItemCardModel {
  const { input, asyncState } = useFeedItemCardResource(item, eagerPreview);
  return { ...buildFeedItemCardPresentation(input), ...asyncState };
}
