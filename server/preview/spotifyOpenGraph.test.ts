import { expect, it } from 'vitest';
import { parseOpenGraph } from './openGraphParser.js';

it('keeps Spotify album tracks in order and excludes other links', () => {
  const html = `
    <meta name="music:song" content="https://open.spotify.com/track/4Wg5L3M5gdP9E3yJr9tZZG">
    <meta name="music:song" content="https://open.spotify.com/album/5n9oHQlYB2XRQZqFrJILxx">
    <meta property="music:song" content="https://open.spotify.com/track/11dFghVXANMlKmJXsNCbNl">
  `;
  const album = new URL('https://open.spotify.com/intl-de/album/5n9oHQlYB2XRQZqFrJILxx');
  expect(parseOpenGraph(html, album).spotifyTrackIds).toEqual(['4Wg5L3M5gdP9E3yJr9tZZG', '11dFghVXANMlKmJXsNCbNl']);
  expect(parseOpenGraph(html, new URL('https://example.com/album/1')).spotifyTrackIds).toBeUndefined();
});
