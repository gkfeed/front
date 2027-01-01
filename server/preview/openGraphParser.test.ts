import { describe, expect, it } from 'vitest';

import { openGraphHtml } from './openGraphTestFixtures.js';
import { parseOpenGraph } from './openGraphParser.js';

describe('parseOpenGraph: generic metadata', () => {
  it('extracts Open Graph metadata regardless of attribute order', () => {
    const html = openGraphHtml(`
      <meta content="Example &amp; Sons" property="og:title">
      <meta property='og:description' content='A useful preview'>
      <meta content="/cover.jpg" property="og:image">
      <meta property="og:site_name" content="Example">
      <meta property="og:type" content="article">
      <meta property="music:release_date" content="2025-02-14">
    `);

    expect(parseOpenGraph(html, new URL('https://example.com/posts/1'))).toEqual({
      url: 'https://example.com/posts/1',
      title: 'Example & Sons',
      description: 'A useful preview',
      image: 'https://example.com/cover.jpg',
      video: null,
      siteName: 'Example',
      type: 'article',
      releaseDate: '2025-02-14',
      providerData: null,
    });
  });

  it('falls back to standard title and description metadata', () => {
    const html = '<title>Fallback title</title><meta name="description" content="Fallback description">';

    expect(parseOpenGraph(html, new URL('https://example.com')).title).toBe('Fallback title');
    expect(parseOpenGraph(html, new URL('https://example.com')).description).toBe('Fallback description');
  });

  it('decodes named entities and trims decoded edge spaces', () => {
    const html = `
      <title>&nbsp;&laquo;Caf&eacute;&raquo; &mdash; menu&nbsp;</title>
      <meta name="description" content="&nbsp;Soup &amp;laquo;&hellip;&nbsp;">
    `;
    expect(parseOpenGraph(html, new URL('https://example.com'))).toMatchObject({
      title: '«Café» — menu',
      description: 'Soup &laquo;…',
    });

    const openGraph = `${html}
      <meta property="og:title" content="&nbsp;&laquo;Social&raquo;&nbsp;">
      <meta property="og:description" content="&nbsp;Tea &ndash; coffee&nbsp;">
    `;
    expect(parseOpenGraph(openGraph, new URL('https://example.com'))).toMatchObject({
      title: '«Social»',
      description: 'Tea – coffee',
    });
  });

  it('ignores metadata that decodes to whitespace', () => {
    const html = '<title>Document title</title><meta property="og:title" content="&nbsp;">';
    expect(parseOpenGraph(html, new URL('https://example.com')).title).toBe('Document title');
  });

  it('decodes ampersands in image URLs without touching entity-like parameters', () => {
    const html = '<meta property="og:image" content="/cover.jpg?a=1&copy=2&amp;reg=3">';
    expect(parseOpenGraph(html, new URL('https://example.com')).image)
      .toBe('https://example.com/cover.jpg?a=1&copy=2&reg=3');
  });

  it('rejects non-http image URLs', () => {
    const html = '<meta property="og:image" content="javascript:alert(1)">';
    expect(parseOpenGraph(html, new URL('https://example.com')).image).toBeNull();
  });

  it('uses the Twitter metadata fallbacks supported by gkbot', () => {
    const html = `
      <meta name="twitter:title" content="Social title">
      <meta name="twitter:description" content="Social description">
      <meta name="twitter:image" value="/social.jpg">
      <meta name="twitter:player:stream" content="/clip.mp4">
    `;

    expect(parseOpenGraph(html, new URL('https://example.com/post'))).toMatchObject({
      title: 'Social title',
      description: 'Social description',
      image: 'https://example.com/social.jpg',
      video: 'https://example.com/clip.mp4',
    });
  });
});
