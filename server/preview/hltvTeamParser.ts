import { parseHTML } from 'linkedom';

import type { HltvMatchSnapshot } from '../../shared/previewContracts.js';
import { resolveHttpUrl } from './html.js';

export function parseHltvMatchTeams(html: string, pageUrl: URL): HltvMatchSnapshot['teams'] {
  const { document } = parseHTML(html);
  const teams = [1, 2].map((side) => {
    const section = document.querySelector(`div.team${side}-gradient`);
    if (!section) return null;
    const name = section.querySelector('div.teamName')?.textContent?.replace(/\s+/g, ' ').trim();
    if (!name) return null;
    const logo = section.querySelector('img.logo[src]:not([src=""]):not(.night-only)');
    return { name, logo: resolveHttpUrl(logo?.getAttribute('src'), pageUrl) };
  });
  return teams[0] && teams[1] ? [teams[0], teams[1]] : null;
}
