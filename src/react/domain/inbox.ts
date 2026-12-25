import type { Feed, FeedInput, ItemShareInput } from '../types';

/** The API keeps one Inbox per user. It has no source URL to resolve. */
export const INBOX_FEED = { type: 'inbox', title: 'Inbox', url: '' } as const satisfies FeedInput;

export const SHARE_NOTE_MAX_LENGTH = 500;

export function isInboxFeed(feed: Pick<Feed, 'type'>): boolean {
  return feed.type.trim() === INBOX_FEED.type;
}

/** Accepts the ID as people write it, with or without a leading #. */
export function parseRecipientId(value: string): number | null {
  const digits = /^#?(\d+)$/.exec(value.trim())?.[1];
  const id = Number(digits);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/** The API limits Unicode code points, not UTF-16 units. */
export function getShareNoteLength(note: string): number {
  return [...note.trim()].length;
}

export function toItemShareInput(itemId: number, recipientUserId: number, note: string): ItemShareInput {
  const trimmedNote = note.trim();
  return { itemId, recipientUserId, ...(trimmedNote ? { note: trimmedNote } : {}) };
}
