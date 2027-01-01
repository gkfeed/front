import { describe, expect, it, vi } from 'vitest';

import { createDetachedRequestExecutionContext } from './application/requestExecutionContext.js';
import { summarizeArticle } from './articleSummary.js';
import { suggestFeedType } from './feedTypeSuggestion.js';
import { toHttpErrorResponse } from './http/httpErrorMapping.js';

const context = createDetachedRequestExecutionContext();
const article = {
  url: 'https://example.com/story', title: 'Story', byline: null, excerpt: null,
  blocks: [{ type: 'paragraph' as const, text: 'Text.' }],
};
const completion = (content: string) => JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content } }] });
const hangingFetch: typeof fetch = (_url, init) => new Promise((_resolve, reject) => {
  init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason));
});

describe.each([
  {
    name: 'article summary',
    label: 'OpenRouter summary',
    call: (fetcher: typeof fetch, requestContext = context) => summarizeArticle(article, requestContext, 'test-key', fetcher),
    invalidBodies: ['null', '{}', completion('not json'), completion('{"sentences":[]}')],
  },
  {
    name: 'feed type suggestion',
    label: 'OpenRouter Decisions',
    call: (fetcher: typeof fetch, requestContext = context) => (
      suggestFeedType({ url: 'https://example.com' }, requestContext, 'test-key', fetcher)
    ),
    invalidBodies: ['null', '{}', '{"answers":{"feed_type":{"type":"choice","choice":"made-up","confidence":1}}}'],
  },
])('OpenRouter failures: $name', ({ label, call, invalidBodies }) => {
  async function failure(fetcher: typeof fetch, requestContext = context) {
    return toHttpErrorResponse(await call(fetcher, requestContext).then(
      () => { throw new Error('Expected a failure'); },
      (error: unknown) => error,
    ));
  }
  const badGateway = (message: string) => ({ status: 502, code: 'openrouter_failed', message });

  it.each([429, 503])('maps HTTP %i without exposing the upstream body', async (status) => {
    expect(await failure(async () => new Response('upstream secret', { status })))
      .toEqual(badGateway(`${label} returned HTTP ${status}`));
  });

  it('maps network failures', async () => {
    expect(await failure(vi.fn().mockRejectedValue(new TypeError('fetch failed: test-key'))))
      .toEqual(badGateway(`${label} request failed`));
  });

  it('maps timeouts', async () => {
    expect(await failure(hangingFetch, { ...context, remainingMs: () => 1 }))
      .toEqual(badGateway(`${label} timed out`));
  });

  it('maps an exhausted budget without making a request', async () => {
    const fetcher = vi.fn();
    expect(await failure(fetcher, { ...context, remainingMs: () => 0 }))
      .toEqual(badGateway(`${label} timed out`));
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('maps non-JSON responses', async () => {
    expect(await failure(async () => new Response('<html>upstream secret</html>')))
      .toEqual(badGateway(`${label} returned invalid JSON`));
  });

  it.each(invalidBodies)('maps invalid output: %s', async (body) => {
    expect(await failure(async () => new Response(body)))
      .toEqual(badGateway(expect.stringMatching(/incomplete|invalid/)));
  });
});
