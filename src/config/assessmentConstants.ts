/**
 * assessmentConstants.ts
 *
 * Threshold constants for assessment scoring and verdict bands.
 * Shared across the assessment engine and presentation layers.
 */

export const VERDICT_THRESHOLDS = {
  RECOMMENDED_MIN: 75,
  CAUTION_MIN: 45,
} as const;

export type Verdict = 'Recommended' | 'Caution' | 'Not recommended';

/**
 * Returns the categorical verdict for a numerical suitability score (0-100).
 */
export function getVerdictForScore(score: number): Verdict {
  if (score >= VERDICT_THRESHOLDS.RECOMMENDED_MIN) {
    return 'Recommended';
  }
  if (score >= VERDICT_THRESHOLDS.CAUTION_MIN) {
    return 'Caution';
  }
  return 'Not recommended';
}

