import { describe, expect, it } from 'vitest';

import { getShareNoteLength, parseRecipientId, toItemShareInput } from './inbox';

describe('Inbox sharing rules', () => {
  it.each([['42', 42], [' #42 ', 42], ['', null], ['0', null], ['-1', null], ['4.2', null], ['4e2', null], ['name', null], ['99999999999999999999', null]])(
    'reads recipient %j as %j', (value, id) => { expect(parseRecipientId(value)).toBe(id); },
  );

  it('counts code points like the API', () => {
    expect(getShareNoteLength(` ${'👍'.repeat(500)} `)).toBe(500);
  });

  it('omits an empty note', () => {
    expect(toItemShareInput(1, 2, '  ')).toEqual({ itemId: 1, recipientUserId: 2 });
    expect(toItemShareInput(1, 2, ' Read this ')).toEqual({ itemId: 1, recipientUserId: 2, note: 'Read this' });
  });
});
