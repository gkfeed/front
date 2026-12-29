export function feedScorePercentages(counts: number[], locale: string) {
  const format = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 });
  const total = counts.reduce((sum, count) => sum + count, 0);
  if (!total) return counts.map(() => format.format(0));

  const whole = counts.map(count => Math.round(count * 100 / total));
  if (whole.reduce((sum, value) => sum + value, 0) === 100) {
    return whole.map(value => format.format(value / 100));
  }

  // Allocate missing tenths by largest remainder. Stable ties follow category order.
  const tenths = counts.map(count => Math.floor(count * 1000 / total));
  const missing = 1000 - tenths.reduce((sum, value) => sum + value, 0);
  const ranked = counts.map((count, index) => ({ index, remainder: count * 1000 % total }))
    .sort((a, b) => b.remainder - a.remainder);
  for (const { index } of ranked.slice(0, missing)) tenths[index]++;
  return tenths.map(value => format.format(value / 1000));
}
