import { describe, expect, it } from 'vitest';

import { parseHltvMatchTeams } from './hltvTeamParser.js';

const pageUrl = new URL('https://www.hltv.org/matches/123');
const opponent = `
  <div class="team2-gradient">
    <img class="logo" src="/bravo.png">
    <div class="teamName">Bravo</div>
  </div>`;

describe('parseHltvMatchTeams', () => {
  it('leaves a missing logo empty instead of borrowing the opponent logo', () => {
    const html = `
      <div class="team1-gradient">
        <div><div class="teamName">Alpha</div></div>
        <img class="logo night-only" src="/alpha-dark.png">
      </div>
      ${opponent}`;

    expect(parseHltvMatchTeams(html, pageUrl)).toEqual([
      { name: 'Alpha', logo: null },
      { name: 'Bravo', logo: 'https://www.hltv.org/bravo.png' },
    ]);
  });

  it('rejects a missing team name even when the opponent has one', () => {
    const html = `<div class="team1-gradient"><img class="logo" src="/alpha.png"></div>${opponent}`;

    expect(parseHltvMatchTeams(html, pageUrl)).toBeNull();
  });
});
