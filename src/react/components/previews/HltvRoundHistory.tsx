import type {
  HltvMatchTeamPreview,
  HltvMatchTeamSidesPreview,
  HltvRoundOutcome,
  HltvRoundPreview,
} from '../../../../shared/previewContracts';
import { useTranslation } from 'react-i18next';
import { HltvRoundIcon } from './HltvRoundIcon';
import {
  buildHltvRoundHistoryModel,
  getHltvRoundSide,
} from './hltvRoundHistoryModel';

const OUTCOME_LABELS: Record<HltvRoundOutcome, string> = {
  ct_win: 'ctWin',
  t_win: 'tWin',
  bomb_defused: 'bombDefused',
  bomb_exploded: 'bombExploded',
  stopwatch: 'stopwatch',
  unknown: 'roundWin',
};

export function HltvRoundHistory({
  teams,
  teamSides,
  roundHistory,
  roundCount,
}: {
  teams: [HltvMatchTeamPreview, HltvMatchTeamPreview];
  teamSides: HltvMatchTeamSidesPreview | null;
  roundHistory: HltvRoundPreview[] | null | undefined;
  roundCount?: number | null;
}) {
  const { t } = useTranslation();
  const model = buildHltvRoundHistoryModel(roundHistory, roundCount);
  if (!model) return null;
  const { lastRound, roundNumbers, results, swapAfterRound } = model;

  return (
    <section className="reader-card__hltv-round-history" aria-label={t('hltv.roundHistory')}>
      {teams.map((team, teamIndex) => (
        <div className="reader-card__hltv-round-history-row" key={team.name}>
          <span className="reader-card__hltv-round-history-team" title={team.name}>
            {team.logo ? (
              <img src={team.logo} alt="" />
            ) : (
              <span aria-hidden="true">{team.name.slice(0, 1).toUpperCase()}</span>
            )}
          </span>
          <div className="reader-card__hltv-round-history-slots">
            {roundNumbers.flatMap((roundNumber) => {
              const result = results.get(roundNumber);
              const won = result?.teamIndex === teamIndex;
              const winner = teamSides
                ? getHltvRoundSide(teamIndex, roundNumber, teamSides, swapAfterRound, lastRound)
                : `team-${teamIndex}`;
              const label = won ? t(`hltv.${OUTCOME_LABELS[result.outcome]}`, { round: roundNumber }) : undefined;
              const swapLabel = teamIndex === 0 ? t('hltv.sideSwap') : undefined;
              const slot = (
                <span
                  className={`reader-card__hltv-round-history-slot${won ? ` reader-card__hltv-round-history-slot--${winner}` : ''}`}
                  key={roundNumber}
                  role={won ? 'img' : undefined}
                  aria-label={label}
                  title={label}
                >
                  {won ? <HltvRoundIcon outcome={result.outcome} /> : null}
                </span>
              );
              if (roundNumber !== swapAfterRound) return [slot];
              return [
                slot,
                <span
                  className={`reader-card__hltv-round-history-swap${swapLabel ? ' reader-card__hltv-round-history-swap--label' : ''}`}
                  key={`swap-${roundNumber}`}
                  role={swapLabel ? 'img' : undefined}
                  aria-label={swapLabel}
                  title={swapLabel}
                  aria-hidden={swapLabel ? undefined : true}
                />,
              ];
            })}
          </div>
        </div>
      ))}
    </section>
  );
}
