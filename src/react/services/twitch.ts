import type { SessionUser, FeedItem } from '../types';
import { getFeedItems } from './feeds';
import { findLiveTwitchItems } from './twitchLiveProbe';

export { isTwitchStreamLive } from './twitchLiveProbe';
export { probeTwitchStreamLive } from './twitchLiveProbe';

export async function getLiveTwitchItems(
  user: SessionUser | null,
  signal?: AbortSignal,
): Promise<FeedItem[]> {
  const items = signal
    ? await getFeedItems(user, 1000, signal)
    : await getFeedItems(user);
  return findLiveTwitchItems(items, signal);
}
