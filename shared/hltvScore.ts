import { isStringPair } from './valueGuards.js';

export function isHltvScore(value: unknown): value is [string, string] {
  return isStringPair(value) && value.every((part) => /^\d+$/.test(part) && Number.isSafeInteger(Number(part)));
}

export function isCompletedHltvMapScore(score: [string, string]): boolean {
  if (!isHltvScore(score)) return false;
  const first = Number(score[0]);
  const second = Number(score[1]);
  return Math.max(first, second) >= 13 && Math.abs(first - second) >= 2;
}

export function isZeroMapScore(score: [string, string]): boolean {
  return score[0] === '0' && score[1] === '0';
}
