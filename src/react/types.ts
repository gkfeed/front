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
}

export interface Credentials {
  username: string;
  password: string;
}

export interface SessionUser {
  id: number;
  name: string;
}
