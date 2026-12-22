import type { OpenGraphPreview } from '../../shared/previewContracts.js';
import type { RequestExecutionContext } from '../application/requestExecutionContext.js';
import { parsePublicHttpUrl } from './publicUrlPolicy.js';
import { fetchHtml } from './pageFetcher.js';
import { findOpenGraphProviderAdapter } from './openGraphProviderAdapters.js';
import { parseOpenGraph as parseGenericOpenGraph } from './openGraphParser.js';

export function parseOpenGraph(html: string, pageUrl: URL): OpenGraphPreview {
  return findOpenGraphProviderAdapter(pageUrl)?.parse(html, pageUrl)
    ?? parseGenericOpenGraph(html, pageUrl);
}

export async function fetchOpenGraph(input: string, context?: RequestExecutionContext): Promise<OpenGraphPreview> {
  const requestedUrl = parsePublicHttpUrl(input);
  const adapter = findOpenGraphProviderAdapter(requestedUrl);
  if (adapter) return adapter.fetch(requestedUrl, context);
  const { html, url } = await fetchHtml(requestedUrl, undefined, {}, context);
  return parseGenericOpenGraph(html, url);
}
