import { useTranslation } from 'react-i18next';

import { RECOMMENDATION_CATEGORIES, type FeedRecommendationScore } from '../../../shared/recommendationScoring';
import { feedScorePercentages } from './feedScorePercentages';
import '../../styles/feed-score-bar.css';

export function FeedScoreBar({ score, title, percentages, large = false }: {
  score?: FeedRecommendationScore;
  title: string;
  percentages?: string[];
  large?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const labels = percentages ?? (score
    ? feedScorePercentages(RECOMMENDATION_CATEGORIES.map(category => score.counts[category]), i18n.language)
    : []);
  const [keep, skip, viewed] = labels;
  const label = score ? t('feedScores.barLabel', {
    title, keep, skip, viewed,
  }) : t('feedScores.noScore', { title });

  return (
    <div className={`feed-score-bar${large ? ' feed-score-bar--large' : ''}`} role="img" aria-label={label} title={label}>
      {score ? RECOMMENDATION_CATEGORIES.map((category, index) => (
        <span key={category} data-category={category} aria-hidden="true"
          style={{ flexGrow: score.probabilities[category], display: score.counts[category] ? undefined : 'none' }}
          title={`${t(`feedScores.categories.${category}`)}: ${labels[index]} · ${score.counts[category]}`} />
      )) : null}
    </div>
  );
}
