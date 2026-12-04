// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { restoreLocalStorage, stubLocalStorage } from '../testUtils';
import { readMediaProgress, writeMediaProgress } from './mediaProgress';

describe('media progress storage', () => {
  beforeEach(stubLocalStorage);
  afterEach(restoreLocalStorage);

  it.each([
    { provider: 'youtube', id: 'abc123xyz' },
    { provider: 'sasflix', id: 'publication-id' },
  ] as const)('saves a backward seek for $provider', ({ provider, id }) => {
    writeMediaProgress(provider, id, 240, 3600);
    writeMediaProgress(provider, id, 120, 3600);

    expect(readMediaProgress(provider, id)).toMatchObject({ position: 120, duration: 3600 });
  });
});
