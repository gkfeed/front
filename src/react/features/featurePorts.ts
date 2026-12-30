import type { Credentials, SessionUser, Feed, FeedCreationInput, FeedCreationResult, FeedItem, ItemShareInput } from '../types';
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
    onProgress?: (items: readonly FeedItem[]) => boolean | void,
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
  updateFeedUrl: (id: number, url: string, user: SessionUser | null) => Promise<Feed[]>;
  createFeed: (feed: FeedCreationInput, user: SessionUser | null) => Promise<FeedCreationResult[]>;
  createInbox: (user: SessionUser | null) => Promise<FeedCreationResult>;
  shareItem: (input: ItemShareInput, idempotencyKey: string, user: SessionUser | null) => Promise<void>;
};

export type FeedItemsCachePort = {
  read: (username: string) => Promise<CachedFeedItems | undefined>;
  write: (username: string, snapshot: ItemSnapshot) => Promise<boolean>;
  removeItem?: (username: string, id: number) => Promise<boolean>;
  updateCursor?: (username: string, cursor: string) => Promise<boolean>;
  applyChanges?: (username: string, upserted: FeedItem[], deletedIds: number[], cursor: string) => Promise<boolean>;
  delete: (username: string) => Promise<boolean>;
};

export type AuthApplicationPort = {
  restoreSession: (signal: AbortSignal) => Promise<SessionUser | null>;
  loginWithPassword: (credentials: Credentials, signal: AbortSignal) => Promise<SessionUser>;
  loginWithPasskey: (signal: AbortSignal) => Promise<SessionUser>;
  logoutSession: (signal: AbortSignal) => Promise<void>;
  canUsePasskey: () => boolean;
};
