import {
  buildFeedItemCardPresentation,
  type FeedItemCardPresentation,
} from '../domain/feedItemCardPresentation';
import { useFeedItemCardResource } from '../hooks/useFeedItemCardResource';
import type { FeedItem } from '../types';

export type FeedItemCardModel = FeedItemCardPresentation & ReturnType<typeof useFeedItemCardResource>['asyncState'];

export function useFeedItemCardModel(item: FeedItem): FeedItemCardModel {
  const { input, asyncState } = useFeedItemCardResource(item);
  return { ...buildFeedItemCardPresentation(input), ...asyncState };
}
