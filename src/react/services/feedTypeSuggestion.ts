import {
  isFeedTypeSuggestion,
  type FeedTypeSuggestion,
} from '../../../shared/feedTypeSuggestion';
import { requestBffJson } from './bffClient';

export async function getFeedTypeSuggestion(
  url: string,
  title: string,
  signal?: AbortSignal,
): Promise<FeedTypeSuggestion> {
  const search = new URLSearchParams({ url });
  if (title.trim()) search.set('title', title.trim());
  return requestBffJson({
    endpoint: '/bff/feed-type',
    input: url,
    search,
    resourceName: 'feed type',
    httpErrorName: 'Feed type',
    validate: isFeedTypeSuggestion,
    signal,
    timeoutMs: 7_000,
  });
}
