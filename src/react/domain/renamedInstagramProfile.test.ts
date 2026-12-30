import { expect, it } from 'vitest';

import { getRenamedInstagramProfile } from './renamedInstagramProfile';

it.each([
  'https://www.instagram.com/new.name_1#feed-renamed',
  'https://instagram.com/new.name_1/#feed-renamed',
])('reads the profile from %s', (link) => {
  expect(getRenamedInstagramProfile(link)).toEqual({
    name: 'new.name_1', url: 'https://www.instagram.com/new.name_1',
  });
});

it.each([
  'https://www.instagram.com/new_name',
  'https://www.instagram.com/new_name#feed-error',
  'https://www.instagram.com/new_name#other#feed-renamed',
  'https://www.instagram.com/new_name?next=evil#feed-renamed',
  'https://www.instagram.com/#feed-renamed',
  'https://www.instagram.com/p/abc#feed-renamed',
  'https://www.instagram.com/explore#feed-renamed',
  'https://www.instagram.com/%6eame#feed-renamed',
  'http://www.instagram.com/new_name#feed-renamed',
  'https://www.instagram.com:8443/new_name#feed-renamed',
  'https://user@www.instagram.com/new_name#feed-renamed',
  'https://www.instagram.com.evil.example/new_name#feed-renamed',
  'https://evil.example/new_name#feed-renamed',
  'javascript:alert(1)#feed-renamed',
  'not a url#feed-renamed',
])('rejects %s', (link) => {
  expect(getRenamedInstagramProfile(link)).toBeNull();
});
