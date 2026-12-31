import { describe, expect, it } from 'vitest';

import { getProviderDataImageUrls, isOpenGraphProviderData } from './providerData.js';
import { hltvProviderDataModule } from './providerData/hltv.js';
import { oneFootballProviderDataModule } from './providerData/oneFootball.js';
import { getVkImageUrls, getVkStatus } from './providerData/vk.js';

describe('provider-data modules', () => {
  it('owns HLTV validation and provider-local image facts', () => {
    const value = {
      provider: 'hltv',
      snapshot: {
        startsAt: null,
        teams: [
          { name: 'Alpha', logo: 'https://cdn.example/alpha.png' },
          { name: 'Bravo', logo: null },
        ],
        status: 'live',
        score: ['1', '0'],
        currentMap: null,
        completedMaps: null,
        playerStats: null,
        teamSides: null,
      },
    };

    expect(hltvProviderDataModule.is(value)).toBe(true);
    expect(isOpenGraphProviderData(value)).toBe(true);
    expect(getProviderDataImageUrls(value)).toEqual(['https://cdn.example/alpha.png']);
  });

  it('owns OneFootball validation without relying on HLTV helpers', () => {
    const value = {
      provider: 'onefootball',
      snapshot: {
        competition: 'LaLiga',
        competitionLogo: 'https://cdn.example/laliga.png',
        teams: [
          { name: 'Barcelona', logo: null },
          { name: 'Rayo Vallecano', logo: 'https://cdn.example/rayo.png' },
        ],
        score: ['5', '2'],
        status: 'Full time',
        normalizedStatus: 'over',
        startsAt: '2026-08-31T19:30:00Z',
      },
    };

    expect(oneFootballProviderDataModule.is(value)).toBe(true);
    for (const normalizedStatus of [undefined, 'Full time', 'LIVE', 4]) {
      expect(oneFootballProviderDataModule.is({ ...value, snapshot: { ...value.snapshot, normalizedStatus } })).toBe(false);
    }
    expect(isOpenGraphProviderData(value)).toBe(true);
    expect(getProviderDataImageUrls(value)).toEqual([
      'https://cdn.example/laliga.png',
      'https://cdn.example/rayo.png',
    ]);
  });

  it('rejects unsupported provider shapes at the serialized boundary', () => {
    expect(isOpenGraphProviderData({ provider: 'unknown', snapshot: {} })).toBe(false);
    expect(isOpenGraphProviderData(undefined)).toBe(false);
    expect(getProviderDataImageUrls(null)).toEqual([]);
  });

  it('accepts deleted VK post data without image assets', () => {
    const value = { provider: 'vk', status: 'deleted' };

    expect(isOpenGraphProviderData(value)).toBe(true);
    expect(getVkStatus(value)).toBe('deleted');
    expect(getProviderDataImageUrls(value)).toEqual([]);
  });

  it('accepts VK galleries without a deletion status', () => {
    const value = { provider: 'vk', images: ['a', 'b'] };

    expect(isOpenGraphProviderData(value)).toBe(true);
    expect(getVkStatus(value)).toBeNull();
    expect(getProviderDataImageUrls(value)).toEqual(value.images);
  });

  it.each([
    { status: 'deleted', images: 42 },
    { status: 42, images: ['a', 'b'] },
    { status: 'deleted', images: ['a', 'b'] },
  ])('rejects mixed VK data with status $status and images $images', (fields) => {
    const value = { provider: 'vk', ...fields };

    expect(isOpenGraphProviderData(value)).toBe(false);
    expect(getVkStatus(value)).toBeNull();
    expect(getVkImageUrls(value)).toEqual([]);
  });

  it('accepts deleted Reddit post data and rejects invalid statuses', () => {
    const value = { provider: 'reddit', status: 'deleted' };
    expect(isOpenGraphProviderData(value)).toBe(true);
    expect(getProviderDataImageUrls(value)).toEqual([]);
    expect(isOpenGraphProviderData({ provider: 'reddit', status: 'active' })).toBe(false);
    expect(isOpenGraphProviderData({ provider: 'reddit' })).toBe(false);
  });
});
