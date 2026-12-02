import type { OpenGraphPreview } from '../../../shared/previewContracts';
import type { FeedTypeSuggestion } from '../../../shared/feedTypeSuggestion';
import type { YoutubeChannelResolution } from '../../../shared/youtubeChannel';
import type { Credentials, SessionUser, Feed, FeedInput, FeedItem, FeedLazyInput } from '../types';
import type { ItemSnapshot, ItemChangesPage, CachedFeedItems } from '../domain/itemSync';

export type FeedQueryPort = {
  getAllFeeds: (user: SessionUser | null, signal?: AbortSignal) => Promise<Feed[]>;
  getFeedById: (
    id: number,
    user: SessionUser | null,
    signal?: AbortSignal,
  ) => Promise<Feed | undefined>;
};

export type FeedItemsPort = {
  syncFeedItems: (
    user: SessionUser | null,
    signal?: AbortSignal,
    onProgress?: (items: FeedItem[]) => boolean | void,
    initialPageSize?: number,
  ) => Promise<ItemSnapshot>;
  getFeedItemChanges: (
    user: SessionUser | null,
    cursor: string,
    signal?: AbortSignal,
  ) => Promise<ItemChangesPage>;
};

export type FeedCommandPort = {
  deleteFeedItemById: (id: number, user: SessionUser | null) => Promise<void>;
  deleteFeedById: (id: number, user: SessionUser | null) => Promise<void>;
  createFeed: (feed: FeedInput, user: SessionUser | null) => Promise<void>;
  createFeedFromUrl: (feed: FeedLazyInput, user: SessionUser | null) => Promise<void>;
};

export type FeedMetadataPort = {
  resolveYoutubeChannel: (url: string, signal?: AbortSignal) => Promise<YoutubeChannelResolution>;
  getOpenGraphPreview: (url: string, signal?: AbortSignal) => Promise<OpenGraphPreview>;
  getFeedTypeSuggestion: (
    url: string,
    title: string,
    signal?: AbortSignal,
  ) => Promise<FeedTypeSuggestion>;
};

export type FeedItemsCachePort = {
  read: (username: string) => Promise<CachedFeedItems | undefined>;
  write: (username: string, snapshot: ItemSnapshot) => Promise<void>;
  removeItem?: (username: string, id: number) => Promise<void>;
  updateCursor?: (username: string, cursor: string) => Promise<void>;
  applyChanges?: (username: string, upserted: FeedItem[], deletedIds: number[], cursor: string) => Promise<void>;
  delete: (username: string) => Promise<void>;
};

export type LiveApplicationPort = {
  getLiveTwitchItems: (
    user: SessionUser | null,
    signal?: AbortSignal,
  ) => Promise<FeedItem[]>;
};

export type LiveUseCases = {
  loadLiveTwitchItems: LiveApplicationPort['getLiveTwitchItems'];
};

export type AuthApplicationPort = {
  restoreSession: (signal: AbortSignal) => Promise<SessionUser | null>;
  loginWithPassword: (credentials: Credentials, signal: AbortSignal) => Promise<SessionUser>;
  loginWithPasskey: (signal: AbortSignal) => Promise<SessionUser>;
  logoutSession: (signal: AbortSignal) => Promise<void>;
  canUsePasskey: () => boolean;
};

export type { TikTokComment, TikTokCommentsPreview } from '../../../shared/tiktokContracts';
