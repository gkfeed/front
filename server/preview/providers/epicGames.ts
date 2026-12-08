import { EPIC_STORE_ORIGIN } from '../../../shared/feedTypes.js';
import type { OpenGraphPreview } from '../../../shared/previewContracts.js';
import { getStringProperty, isRecord } from '../../../shared/valueGuards.js';
import type { RequestExecutionContext } from '../../application/requestExecutionContext.js';
import { MAX_RESPONSE_BYTES, readLimitedJson, responseTooLarge } from '../bodyAdapters.js';
import { PreviewError } from '../errors.js';
import { resolveHttpUrl } from '../html.js';
import type { OpenGraphProviderAdapter } from '../openGraphProviderAdapter.js';
import { parseOpenGraph } from '../openGraphParser.js';
import { fetchHtml } from '../pageFetcher.js';
import { TWITTERBOT_USER_AGENT } from '../previewFetchers.js';
import { safeDecodeURIComponent } from '../publicUrlPolicy.js';
import { fetchPublicResponse } from '../remoteHttp.js';

const promotionsUrl = new URL(
  'https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=en-US&country=US&allowCountries=US',
);
const siteName = 'Epic Games Store';

export const epicGamesOpenGraphAdapter: OpenGraphProviderAdapter = {
  matches: (url) => getProductPath(url) !== null,
  async fetch(url, context) {
    try {
      const preview = await fetchPromotionPreview(url, context);
      if (preview) return preview;
    } catch (error) {
      if (context?.signal.aborted) throw error;
    }

    // Older giveaways may have left the promotions catalog.
    const page = await fetchHtml(url, TWITTERBOT_USER_AGENT, { metadataOnly: true }, context);
    return parseStorePreview(page.html, page.url);
  },
  parse: parseStorePreview,
};

function parseStorePreview(html: string, url: URL): OpenGraphPreview {
  return { ...parseOpenGraph(html, url), siteName, type: 'product' };
}

function getProductPath(url: URL): string | null {
  if (url.origin !== EPIC_STORE_ORIGIN) return null;
  const path = url.pathname.replace(/^\/[a-z]{2}(?:-[a-z]{2})?\/(?=(?:p|bundles)\/)/i, '/')
    .replace(/\/+$/, '');
  return /^\/(?:p|bundles)\/.+/.test(path) ? safeDecodeURIComponent(path) : null;
}

async function fetchPromotionPreview(url: URL, context?: RequestExecutionContext): Promise<OpenGraphPreview | null> {
  const response = await fetchPublicResponse(promotionsUrl, {
    accept: 'application/json',
    userAgent: TWITTERBOT_USER_AGENT,
    invalidRedirectMessage: 'The Epic Games catalog returned an invalid redirect',
    tooManyRedirectsMessage: 'The Epic Games catalog redirected too many times',
    upstreamMessage: (status) => `The Epic Games catalog returned HTTP ${status}`,
    fetchFailedMessage: () => 'The Epic Games catalog could not be fetched',
    fetchFailedCode: 'fetch_failed',
  }, context);
  const payload = await readLimitedJson(response, {
    maximumBytes: MAX_RESPONSE_BYTES,
    tooLarge: responseTooLarge,
    invalidJson: () => new PreviewError('The Epic Games catalog returned invalid JSON', 'fetch_failed'),
    context,
  });
  const store = isRecord(payload) && isRecord(payload.data) && isRecord(payload.data.Catalog)
    ? payload.data.Catalog.searchStore
    : null;
  if (!isRecord(store) || !Array.isArray(store.elements)) return null;

  const path = getProductPath(url);
  const offer = store.elements.filter(isRecord).find((element) => getOfferPath(element) === path);
  if (!offer || !Array.isArray(offer.keyImages)) return null;

  const images = offer.keyImages.filter(isRecord);
  for (const type of ['OfferImageWide', 'DieselStoreFrontWide', 'OfferImageTall', 'Thumbnail']) {
    const image = resolveHttpUrl(getStringProperty(images.find((image) => image.type === type), 'url'), promotionsUrl);
    if (!image) continue;
    return {
      url: url.href,
      title: getStringProperty(offer, 'title'),
      description: getStringProperty(offer, 'description'),
      image,
      video: null,
      siteName,
      type: 'product',
      providerData: null,
    };
  }
  return null;
}

function getOfferPath(offer: Record<string, unknown>): string | null {
  const offerMappings = offer.offerMappings;
  const catalogMappings = isRecord(offer.catalogNs) ? offer.catalogNs.mappings : null;
  const mappings = [
    ...(Array.isArray(offerMappings) ? offerMappings : []),
    ...(Array.isArray(catalogMappings) ? catalogMappings : []),
  ];
  // Match the link built by the Epic free games feed, including bundle routes.
  const slug = (mappings.map((mapping) => getStringProperty(mapping, 'pageSlug')).find(Boolean)
    || getStringProperty(offer, 'productSlug')
    || getStringProperty(offer, 'urlSlug'))
    ?.replace(/\/home$/, '').replace(/^\/+|\/+$/g, '');
  if (!slug) return null;
  const isBundle = Array.isArray(offer.categories)
    && offer.categories.some((category) => getStringProperty(category, 'path') === 'bundles');
  return `/${isBundle ? 'bundles' : 'p'}/${slug}`;
}
