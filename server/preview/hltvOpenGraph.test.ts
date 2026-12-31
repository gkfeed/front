import { describe, expect, it } from 'vitest';

import {
  parseHltvScorebotLog,
  parseHltvScoreboardSnapshot,
  parseHltvScoreboardUpdate,
} from './hltvScorebotParser.js';
import { parseOpenGraph } from './openGraph.js';

const mapHtml = (name: string) => `<div class="mapholder"><div class="mapname">${name}</div></div>`;

function parseHltv(html: string) {
  return parseOpenGraph(html, new URL('https://www.hltv.org/matches/2396277/ww-vs-tdk-event'));
}

describe('parseOpenGraph: HLTV provider', () => {
  it('extracts the scheduled start from an HLTV match page', () => {
    const html = `
      <meta property="og:title" content="Liquid vs Spirit">
      <div class="timeAndEvent">
        <div class="time" data-time-format="HH:mm" data-unix="1784829900000">20:05</div>
        <div class="date" data-unix="1784829900000">23rd of July 2026</div>
        <div class="event text-ellipsis"><a href="/events/7557/blast-bounty-2026-season-2">BLAST Bounty 2026 Season 2</a></div>
      </div>
      <div class="team1-gradient">
        <img alt="Liquid" src="/teamlogo/liquid.png" class="logo">
        <div class="teamName">Liquid</div>
      </div>
      <div class="team2-gradient">
        <img alt="Spirit" src="https://cdn.example/spirit.png" class="logo day-only">
        <img alt="Spirit" src="https://cdn.example/spirit-dark.png" class="logo night-only">
        <div class="teamName">Spirit</div>
      </div>
    `;

    expect(parseHltv(html)).toMatchObject({
      providerData: {
        provider: 'hltv',
        snapshot: {
          startsAt: '2026-07-23T18:05:00.000Z',
          tournament: 'BLAST Bounty 2026 Season 2',
          teams: [
            { name: 'Liquid', logo: 'https://www.hltv.org/teamlogo/liquid.png' },
            { name: 'Spirit', logo: 'https://cdn.example/spirit.png' },
          ],
        },
      },
    });
  });

  it('extracts and updates the series score only while an HLTV match is live', () => {
    const html = `
      <div class="timeAndEvent">
        <div class="countdown" data-time-countdown="LIVE">LIVE</div>
      </div>
      <div class="mapholder">
        <div class="results played">
          <div class="map-name-holder"><div class="mapname">Mirage</div></div>
          <div class="results-left won pick"><div class="results-team-score">13</div></div>
          <div class="results-center"><a class="results-stats" href="/stats/matches/mapstatsid/1">STATS</a></div>
          <span class="results-right lost"><div class="results-team-score">10</div></span>
        </div>
      </div>
      <div class="mapholder">
        <div class="results played">
          <div class="map-name-holder"><div class="mapname">Anubis</div></div>
          <div class="results-left won"><div class="results-team-score">12</div></div>
          <span class="results-right lost pick"><div class="results-team-score">10</div></span>
        </div>
      </div>
      <div class="mapholder">
        <div class="results optional">
          <div class="results-left tie"><div class="results-team-score">-</div></div>
          <span class="results-right tie"><div class="results-team-score">-</div></span>
        </div>
      </div>
    `;

    expect(parseHltv(html)).toMatchObject({
      providerData: {
        provider: 'hltv',
        snapshot: {
          status: 'live',
          score: ['1', '0'],
          currentMap: { name: 'Anubis', score: ['12', '10'] },
          completedMaps: [{ name: 'Mirage', score: ['13', '10'] }],
        },
      },
    });

    expect(parseHltv(html.replace('LIVE</div>', 'Match over</div>'))).toMatchObject({
      providerData: {
        provider: 'hltv',
        snapshot: {
          status: 'over',
          score: ['1', '0'],
          currentMap: null,
        },
      },
    });
  });

  it('ignores numeric attributes in separate stats and combined K-D cells', () => {
    const html = `
      <div class="timeAndEvent"><div class="countdown">Match over</div></div>
      <table class="totalstats"><tr>
        <td class="players"><a href="/player/1/alpha">alpha</a></td>
        <td class="st-kills" data-id="99">7</td>
        <td class="st-deaths"><span data-id="98">3</span></td>
        <td class="st-assists" data-id="97">2</td>
        <td class="adr" data-id="96">91.3</td>
        <td class="rating"><span data-id="95">1.58</span></td>
      </tr></table>
      <table class="totalstats"><tr>
        <td class="players"><a href="/player/2/bravo">bravo</a></td>
        <td class="kd" data-id="94"><span data-id="93">3</span>-7</td>
        <td class="adr">64.5</td>
        <td class="rating">0.72</td>
      </tr></table>`;

    expect(parseHltv(html).providerData).toMatchObject({
      snapshot: {
        playerStats: [
          [{ nickname: 'alpha', kills: 7, deaths: 3, assists: 2, adr: 91.3, rating: 1.58 }],
          [{ nickname: 'bravo', kills: 3, deaths: 7, adr: 64.5, rating: 0.72 }],
        ],
      },
    });
  });

  it('extracts aggregate player stats and ratings from a completed match', () => {
    const playerTable = (team: string, nickname: string, kills: number, deaths: number, adr: number, rating: number) => `
      <table class="table totalstats">
        <caption>${team}</caption>
        <tbody>
          <tr>
            <td class="players"><a href="/player/1/${nickname}"><span class="player-nick">${nickname}</span></a></td>
            <td class="kd text-center traditional-data">${kills}-${deaths}</td>
            <td class="adr text-center traditional-data">${adr}</td>
            <td class="rating text-center ratingPositive">${rating}</td>
          </tr>
        </tbody>
      </table>`;
    const html = `
      <div class="timeAndEvent"><div class="countdown">Match over</div></div>
      ${playerTable('Alpha', 'alpha', 40, 22, 102.4, 1.58)}
      ${playerTable('Bravo', 'bravo', 22, 40, 64.5, 0.72)}
      ${playerTable('Alpha map', 'map-alpha', 20, 10, 100, 1.5)}
      ${playerTable('Bravo map', 'map-bravo', 10, 20, 60, 0.8)}
    `;

    expect(parseHltv(html).providerData).toMatchObject({
      provider: 'hltv',
      snapshot: {
        status: 'over',
        playerStats: [
          [{ nickname: 'alpha', kills: 40, deaths: 22, adr: 102.4, rating: 1.58 }],
          [{ nickname: 'bravo', kills: 22, deaths: 40, adr: 64.5, rating: 0.72 }],
        ],
      },
    });
  });
});

describe('parseHltvScoreboard: external payloads', () => {
  it('maps a Scorebot update back to the HLTV team order and map name', () => {
    expect(parseHltvScoreboardUpdate({
      mapName: 'de_dust2',
      ctTeamId: 5973,
      tTeamId: 7020,
      ctTeamScore: 2,
      tTeamScore: 3,
    }, mapHtml('Dust2'), '5973')).toEqual({ name: 'Dust2', score: ['2', '3'] });

    expect(parseHltvScoreboardUpdate({
      mapName: 'de_dust2',
      ctTeamId: 7020,
      tTeamId: 5973,
      ctTeamScore: 5,
      tTeamScore: 7,
    }, mapHtml('Dust2'), '5973')).toEqual({ name: 'Dust2', score: ['7', '5'] });
  });

  it('extracts live player statistics from a Scorebot update', () => {
    const player = {
      nick: 'NAF',
      score: 7,
      deaths: 3,
      assists: 2,
      damagePrRound: 91.26,
    };

    expect(parseHltvScoreboardSnapshot({
      mapName: 'de_dust2',
      ctTeamId: 5973,
      tTeamId: 7020,
      ctTeamScore: 4,
      tTeamScore: 2,
      CT: [player],
      TERRORIST: [{ nick: 'donk', score: 5, deaths: 4, assists: 1, damagePrRound: 84 }],
    }, mapHtml('Dust2'), '5973')).toMatchObject({
      teamSides: ['ct', 't'],
      playerStats: [
        [{ nickname: 'NAF', kills: 7, deaths: 3, assists: 2, adr: 91.3 }],
        [{ nickname: 'donk', kills: 5, deaths: 4, assists: 1, adr: 84 }],
      ],
    });
  });

  it('extracts the native Scorebot match-history rows', () => {
    expect(parseHltvScoreboardSnapshot({
      mapName: 'de_dust2',
      ctTeamId: 5973,
      tTeamId: 7020,
      ctTeamScore: 2,
      tTeamScore: 1,
      ctMatchHistory: {
        firstHalf: [
          { type: 'Lost', roundOrdinal: 1 },
          { type: 'Bomb_Defused', roundOrdinal: 2 },
        ],
        secondHalf: [],
      },
      terroristMatchHistory: {
        firstHalf: [
          { type: 'Target_Bombed', roundOrdinal: 1 },
          { type: 'Lost', roundOrdinal: 2 },
        ],
        secondHalf: [],
      },
      CT: [],
      TERRORIST: [],
    }, mapHtml('Dust2'), '5973')?.roundHistory).toEqual([
      { round: 1, teamIndex: 1, outcome: 'bomb_exploded', half: 1 },
      { round: 2, teamIndex: 0, outcome: 'bomb_defused', half: 1 },
    ]);
  });

  it('keeps round winners with their team after the half-side swap', () => {
    expect(parseHltvScoreboardSnapshot({
      mapName: 'de_ancient',
      // Team 7020 is CT now, but team 5973 started the map on CT.
      ctTeamId: 7020,
      tTeamId: 5973,
      startingCt: 5973,
      startingT: 7020,
      ctTeamScore: 2,
      tTeamScore: 2,
      ctMatchHistory: {
        firstHalf: [{ type: 'CTs_Win', roundOrdinal: 1 }],
        secondHalf: [{ type: 'CTs_Win', roundOrdinal: 3 }],
      },
      terroristMatchHistory: {
        firstHalf: [{ type: 'Target_Bombed', roundOrdinal: 2 }],
        secondHalf: [{ type: 'Target_Bombed', roundOrdinal: 4 }],
      },
      CT: [],
      TERRORIST: [],
    }, mapHtml('Ancient'), '5973')?.roundHistory).toEqual([
      { round: 1, teamIndex: 0, outcome: 'ct_win', half: 1 },
      { round: 2, teamIndex: 1, outcome: 'bomb_exploded', half: 1 },
      { round: 3, teamIndex: 1, outcome: 'ct_win', half: 2 },
      { round: 4, teamIndex: 0, outcome: 'bomb_exploded', half: 2 },
    ]);
  });

  it('maps Scorebot round history to the HLTV team order', () => {
    expect(parseHltvScoreboardSnapshot({
      mapName: 'de_dust2',
      ctTeamId: 5973,
      tTeamId: 7020,
      ctTeamScore: 2,
      tTeamScore: 1,
      roundHistory: [
        { round: 1, winner: 'T', winType: 'bomb_exploded' },
        { round: 2, winner: 'CT', winType: 'ct_win' },
      ],
      CT: [],
      TERRORIST: [],
    }, mapHtml('Dust2'), '5973')?.roundHistory).toEqual([
      { round: 1, teamIndex: 1, outcome: 'bomb_exploded' },
      { round: 2, teamIndex: 0, outcome: 'ct_win' },
    ]);
  });

  it('aligns a reversed one-round history with the live map score', () => {
    expect(parseHltvScoreboardSnapshot({
      mapName: 'de_nuke',
      ctTeamId: 5973,
      tTeamId: 7020,
      ctTeamScore: 0,
      tTeamScore: 1,
      roundHistory: [
        { round: 1, winner: 'CT', winType: 'ct_win' },
      ],
      CT: [],
      TERRORIST: [],
    }, mapHtml('Nuke'), '5973')?.roundHistory).toEqual([
      { round: 1, teamIndex: 1, outcome: 'ct_win' },
    ]);
  });

  it('normalizes a mismatched winner distribution to the live map score', () => {
    expect(parseHltvScoreboardSnapshot({
      mapName: 'de_nuke',
      ctTeamId: 5973,
      tTeamId: 7020,
      ctTeamScore: 1,
      tTeamScore: 2,
      roundHistory: [
        { round: 1, winner: 'CT', winType: 'ct_win' },
        { round: 2, winner: 'CT', winType: 'ct_win' },
        { round: 3, winner: 'CT', winType: 'ct_win' },
      ],
      CT: [],
      TERRORIST: [],
    }, mapHtml('Nuke'), '5973')?.roundHistory).toEqual([
      { round: 1, teamIndex: 0, outcome: 'ct_win' },
      { round: 2, teamIndex: 1, outcome: 'ct_win' },
      { round: 3, teamIndex: 1, outcome: 'ct_win' },
    ]);
  });

  it('extracts round results from Scorebot log events', () => {
    expect(parseHltvScorebotLog({
      log: [
        {
          RoundEnd: {
            counterTerroristScore: 0,
            terroristScore: 1,
            winner: 'TERRORIST',
            winType: 'Target_Bombed',
          },
        },
        {
          RoundEnd: {
            counterTerroristScore: 1,
            terroristScore: 1,
            winner: 'CT',
            winType: 'Target_Saved',
          },
        },
        {
          RoundEnd: {
            counterTerroristScore: 1,
            terroristScore: 2,
            winner: 7020,
            winType: 'Target_Defused',
          },
        },
      ],
    }, 5973, 5973, 7020)).toEqual([
      { round: 1, teamIndex: 1, outcome: 'bomb_exploded' },
      { round: 2, teamIndex: 0, outcome: 'stopwatch' },
      { round: 3, teamIndex: 1, outcome: 'bomb_defused' },
    ]);
  });

  it('parses HLTV round-history scoreboard icons from a map overview', () => {
    const html = `
      <div class="round-history">
        <img src="/img/static/scoreboard/bomb_exploded.svg" alt="1-0">
        <img src="/img/static/scoreboard/emptyHistory.svg" alt="">
        <img src="/img/static/scoreboard/emptyHistory.svg" alt="">
        <img src="/img/static/scoreboard/ct_win.svg" alt="1-1">
      </div>
    `;

    expect(parseHltv(html).providerData).toMatchObject({
      provider: 'hltv',
      snapshot: {
        roundHistory: [
          { round: 1, teamIndex: 0, outcome: 'bomb_exploded' },
          { round: 2, teamIndex: 1, outcome: 'ct_win' },
        ],
      },
    });
  });

  it('does not carry completed-map round icons into a new 0:0 map', () => {
    const html = `
      <div class="timeAndEvent"><div class="countdown">LIVE</div></div>
      <div class="mapholder">
        <div class="mapname">Ancient</div>
        <a class="results-stats" href="/stats/matches/mapstatsid/1">STATS</a>
        <div class="round-history">
          <img src="/img/static/scoreboard/ct_win.svg" alt="1-0">
          <img src="/img/static/scoreboard/emptyHistory.svg" alt="">
          <img src="/img/static/scoreboard/emptyHistory.svg" alt="">
          <img src="/img/static/scoreboard/t_win.svg" alt="0-1">
        </div>
      </div>
      <div class="mapholder">
        <div class="mapname">Nuke</div>
        <div class="results-team-score">0</div>
        <div class="results-team-score">0</div>
      </div>
    `;

    expect(parseHltv(html).providerData).toMatchObject({
      provider: 'hltv',
      snapshot: {
        currentMap: { name: 'Nuke', score: ['0', '0'] },
        roundHistory: null,
      },
    });
  });

  it('rejects malformed Scorebot payloads without unsafe object assumptions', () => {
    const invalidPayloads: unknown[] = [
      null,
      [],
      { mapName: 'de_dust2', ctTeamId: {}, tTeamId: 7020, ctTeamScore: 1, tTeamScore: 2 },
      { mapName: 'de_dust2', ctTeamId: 5973, tTeamId: 7020, ctTeamScore: '', tTeamScore: 2 },
    ];

    invalidPayloads.forEach((payload) => {
      expect(parseHltvScoreboardSnapshot(payload, mapHtml('Dust2'), '5973')).toBeNull();
    });

    expect(parseHltvScoreboardSnapshot({
      mapName: 'de_dust2',
      ctTeamId: 5973,
      tTeamId: 7020,
      ctTeamScore: 1,
      tTeamScore: 2,
      CT: [{ score: {} }],
    }, mapHtml('Dust2'), '5973')?.playerStats).toEqual([[], []]);
  });
});
