import { isOneFootballMatchUrl } from '../../../shared/urlRules.js';
import { createHtmlOpenGraphAdapter } from '../openGraphProviderAdapter.js';
import { parseOpenGraph } from '../openGraphParser.js';
import { parseOneFootballProviderData } from '../oneFootballProviderParser.js';

const BROWSER_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) '
  + 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

// OneFootball sends social crawlers a metadata-only page without the score.
export const oneFootballOpenGraphAdapter = createHtmlOpenGraphAdapter(
  isOneFootballMatchUrl, parseOneFootballOpenGraph, { userAgent: BROWSER_USER_AGENT },
);

function parseOneFootballOpenGraph(html: string, pageUrl: URL) {
  return {
    ...parseOpenGraph(html, pageUrl),
    providerData: parseOneFootballProviderData(html, pageUrl),
  };
}
