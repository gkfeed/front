import { describe, expect, it } from 'vitest';

import en from './en';
import ru from './ru';

function messages(dictionary: Record<string, unknown>, prefix = ''): Map<string, string> {
  const result = new Map<string, string>();
  for (const [name, value] of Object.entries(dictionary)) {
    const key = prefix + name;
    if (typeof value === 'string') result.set(key, value);
    else for (const [path, message] of messages(value as Record<string, unknown>, key + '.')) {
      result.set(path, message);
    }
  }
  return result;
}

describe('Russian translations', () => {
  it('covers the English keys, interpolation variables and Russian plural categories', () => {
    const english = messages(en);
    const russian = messages(ru);
    const variables = (text: string) => text.match(/{{[^}]+}}/g)?.sort() ?? [];
    for (const key of english.keys()) expect(russian.has(key), key).toBe(true);
    for (const [key, value] of russian) {
      const base = key.replace(/_(one|few|many|other)$/, '');
      const original = english.get(key) ?? english.get(base + '_other') ?? english.get(base);
      expect(original, key).toBeDefined();
      expect(value.trim(), key).not.toBe('');
      expect(variables(value), key).toEqual(variables(original!));
      if (key !== base) {
        for (const category of ['one', 'few', 'many', 'other']) {
          expect(russian.has(base + '_' + category), key).toBe(true);
        }
      }
    }
  });
});
