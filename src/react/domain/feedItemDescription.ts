import { normalizeExternalText } from '../../../shared/text';
import { GOG_STORE_ORIGIN } from '../../../shared/feedTypes';

export function getGogOfferDescription(text: string, url: URL | null): string | null {
  if (url?.origin !== GOG_STORE_ORIGIN || !url.pathname.startsWith('/en/game/')) {
    return null;
  }

  // The items API omits the subscription type, so match the parser's giveaway copy.
  return text.startsWith('Offer ends: ') || text === 'Offer end date unknown' ? text : null;
}

export function getFeedItemDescription(content: string, title: string): string | null {
  if (!content || typeof DOMParser === 'undefined') return null;

  const document = new DOMParser().parseFromString(content, 'text/html');
  document.querySelectorAll('script, style, noscript').forEach((element) => element.remove());
  const description = normalizeExternalText(document.body.textContent ?? '');
  const normalizedTitle = normalizeExternalText(title).toLocaleLowerCase();
  return description && description.toLocaleLowerCase() !== normalizedTitle ? description : null;
}

export function getRutubeVideoDescription(content: string): string | null {
  // The RuTube parser prepends the escaped video title and two line breaks.
  const separator = '<br><br>';
  const titleEnd = content.indexOf(separator);
  if (titleEnd < 0) return null;

  const description = content.slice(titleEnd + separator.length);
  return getFeedItemDescription(description.replaceAll('<br>', ' '), '');
}
