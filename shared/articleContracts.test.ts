import { describe, expect, it } from 'vitest';

import { isArticlePreview } from './articleContracts';

const accepts = (block: unknown) => isArticlePreview({
  url: 'https://example.com', title: 'Story', byline: null, excerpt: null, blocks: [block],
});

describe('isArticlePreview', () => {
  it('accepts code blocks and lists with or without a start number', () => {
    expect(accepts({ type: 'code', text: 'a\n  b' })).toBe(true);
    expect(accepts({ type: 'list', items: ['a'], ordered: true })).toBe(true);
    expect(accepts({ type: 'list', items: ['a'], ordered: true, start: 2 })).toBe(true);
  });

  it('rejects malformed code blocks and start numbers', () => {
    expect(accepts({ type: 'code' })).toBe(false);
    expect(accepts({ type: 'list', items: ['a'], ordered: true, start: '2' })).toBe(false);
  });
});
