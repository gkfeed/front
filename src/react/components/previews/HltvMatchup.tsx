import type { HltvMatchSnapshot, HltvMatchTeamPreview } from '../../../../shared/previewContracts';
import { useTranslation } from 'react-i18next';

import { isCompletedHltvMapScore } from './hltvPresentation';
import { HltvCountdown } from './HltvCountdown';
import { HltvPlayerStats } from './HltvPlayerStats';
import { HltvMatchupScore } from './HltvMatchupScore';
import { HltvMatchMeta } from './HltvMatchMeta';

export function HltvMatchup({
  teams,
  href,
  snapshot,
}: {
  teams: [HltvMatchTeamPreview, HltvMatchTeamPreview];
  href: string;
  snapshot: HltvMatchSnapshot;
}) {
  const { t } = useTranslation();
  const { score, status, currentMap, completedMaps, playerStats, teamSides } = snapshot;
  const isLive = status === 'live';
  const isCompleted = status === 'over';
  const otherMaps = (completedMaps ?? []).filter((map) => map.name !== currentMap?.name);
  const showSides = isLive && teamSides && !(currentMap && isCompletedHltvMapScore(currentMap.score));
  const label = [
    `${teams[0].name} ${t('hltv.versus')} ${teams[1].name}`,
    score && t('hltv.score', {
      status: isLive ? t('hltv.statusLive') : t('hltv.statusFinal'),
      first: score[0],
      second: score[1],
    }),
    isLive && currentMap && t('hltv.currentMap', {
      name: currentMap.name,
      first: currentMap.score[0],
      second: currentMap.score[1],
    }),
    otherMaps.length > 0 && t('hltv.completedMaps', {
      maps: otherMaps.map((map) => `${map.name} ${map.score[0]} ${t('hltv.to')} ${map.score[1]}`).join(', '),
    }),
    ...(showSides ? teams.map((team, index) => `${team.name} ${teamSides[index]!.toUpperCase()}`) : []),
  ].filter(Boolean).join(', ');

  return (
    <div className="reader-card__hltv-live-card">
      <HltvMatchMeta tournament={snapshot.tournament} startsAt={snapshot.startsAt} />
      <a
        className="reader-card__hltv-matchup"
        href={href}
        target="_blank"
        rel="noreferrer"
        aria-label={label}
      >
        <HltvMatchupTeam team={teams[0]} />
        <HltvMatchupScore
          score={score}
          isLive={isLive}
          currentMap={currentMap}
          completedMaps={otherMaps}
          teamSides={teamSides}
        />
        <HltvMatchupTeam team={teams[1]} />
      </a>
      {snapshot.startsAt ? <HltvCountdown startsAt={snapshot.startsAt} /> : null}
      {isLive || (isCompleted && playerStats?.some((team) => team.length > 0)) ? (
        <HltvPlayerStats
          teams={teams}
          playerStats={playerStats}
          currentMap={isLive ? currentMap : null}
          teamSides={teamSides}
          roundHistory={isLive ? snapshot.roundHistory : null}
          isFinal={isCompleted}
        />
      ) : null}
    </div>
  );
}

function HltvMatchupTeam({ team }: { team: HltvMatchTeamPreview }) {
  return (
    <span className="reader-card__hltv-team">
      {team.logo ? (
        <img src={team.logo} alt="" />
      ) : (
        <span className="reader-card__hltv-monogram" aria-hidden="true">
          {team.name.slice(0, 2).toUpperCase()}
        </span>
      )}
      <strong>{team.name}</strong>
    </span>
  );
}
