export function firstDefined(...values: unknown[]): unknown {
  return values.find((value) => value != null && (typeof value !== 'string' || value.trim() !== ''));
}

export function parseFiniteNumber(value: unknown): number | null {
  if (typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value.trim())) value = Number(value);
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

export function parseCount(value: unknown): number | null {
  const count = parseFiniteNumber(value);
  return Number.isSafeInteger(count) ? count : null;
}
