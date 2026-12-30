export interface FeedInput {
  title: string;
  type: string;
  url: string;
}

export type FeedCreationInput = {
  url: string;
  title?: string;
} & (
  | { type?: string; types?: never }
  | { type?: never; types: string[] }
);

export interface FeedCreationResult {
  created: boolean;
  item: Feed & { userid: number };
}

export interface Feed extends FeedInput {
  id: number;
}

export interface FeedItem {
  id: number;
  feedId: number;
  link: string;
  title: string;
  text: string;
  /** When the parser reported the failure. Present only on feed errors. */
  failedAt?: string;
  delivery?: ItemDelivery;
}

/** Present on items another user shared into this user's Inbox. */
export interface ItemDelivery {
  id: string;
  senderUserId: number;
  note?: string;
  createdAt: string;
}

export interface ItemShareInput {
  itemId: number;
  recipientUserId: number;
  note?: string;
}

export interface Credentials {
  username: string;
  password: string;
}

export interface SessionUser {
  id: number;
  name: string;
}
