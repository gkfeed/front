import type { OpenGraphPreview } from '../../shared/previewContracts.js';
import type { RequestExecutionContext } from '../application/requestExecutionContext.js';
import { fetchHtml } from './pageFetcher.js';

export interface OpenGraphProviderAdapter {
  matches(url: URL): boolean;
  fetch(url: URL, context?: RequestExecutionContext): Promise<OpenGraphPreview>;
  parse(html: string, pageUrl: URL): OpenGraphPreview;
}

export function createHtmlOpenGraphAdapter(
  matches: OpenGraphProviderAdapter['matches'],
  parse: OpenGraphProviderAdapter['parse'],
  options: { userAgent?: string; maxBytes?: number; truncateAtLimit?: boolean } = {},
): OpenGraphProviderAdapter {
  const { userAgent, ...bodyOptions } = options;
  return {
    matches,
    parse,
    async fetch(input, context) {
      const { html, url } = await fetchHtml(input, userAgent, bodyOptions, context);
      return parse(html, url);
    },
  };
}
