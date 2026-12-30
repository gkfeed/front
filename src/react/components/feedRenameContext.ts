import { createContext } from 'react';
import type { FeedItem } from '../types';

/** Moves the item's subscription to the new profile URL and removes the item. */
export type RenameFeed = (item: FeedItem, url: string) => Promise<void>;

export const FeedRenameContext = createContext<RenameFeed | undefined>(undefined);
