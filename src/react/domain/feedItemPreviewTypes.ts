export interface FeedItemPreview {
  src: string;
  alt: FeedItemPreviewAlt;
  type?: 'video' | 'embed';
  poster?: string;
  fallbackSrc?: string;
  imageUrls?: string[];
}

export type FeedItemPreviewAlt =
  | { kind: 'item' | 'video' | 'youtube' | 'tiktok' | 'matreshka' | 'sasflix' | 'vk'; title: string | null }
  | { kind: 'twitch'; channel: string };

export type FeedItemProviderIdentity =
  | { provider: 'generic'; simpleImage: boolean }
  | { provider: 'hltv' }
  | { provider: 'instagram'; media: 'photo' | 'video' }
  | { provider: 'kick'; channel: string }
  | { provider: 'liquipedia' }
  | { provider: 'liveball' }
  | { provider: 'matreshka'; videoId: string }
  | { provider: 'onefootball'; simpleImage: boolean }
  | { provider: 'reddit'; simpleImage: boolean }
  | { provider: 'rezka'; simpleImage: boolean }
  | { provider: 'sasflix'; publicationId: string }
  | { provider: 'spotify'; simpleImage: boolean }
  | { provider: 'tiktok' }
  | { provider: 'twitch'; channel: string }
  | { provider: 'vk' }
  | { provider: 'youtube'; videoId: string };

export type FeedItemProvider = FeedItemProviderIdentity['provider'];

export type FeedItemProviderViewModel = FeedItemProviderIdentity & {
  url: URL | null;
  hostname: string | null;
  localPreview: FeedItemPreview | null;
};
