import { EPIC_FREE_GAMES_FEED, type FeedType } from '../../../shared/feedTypes';

export const LIVEBALL_FEED = {
  type: 'liveball',
  title: 'Liveball',
  url: 'https://liveball.sx/',
} as const;

export const FEED_SUBSCRIPTION_PRESETS = [
  { type: EPIC_FREE_GAMES_FEED.type, url: EPIC_FREE_GAMES_FEED.url, titleKey: 'creator.presets.epicFreeGames' },
  { type: LIVEBALL_FEED.type, url: LIVEBALL_FEED.url, titleKey: 'creator.presets.liveball' },
  { type: 'shiki:ongoing', url: 'https://shikimori.one/', titleKey: 'creator.presets.shikiOngoing' },
] as const satisfies readonly { type: FeedType; url: string; titleKey: string }[];
