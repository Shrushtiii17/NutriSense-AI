/**
 * Helper to combine conditional CSS class names
 */
export function cn(...classes: (string | boolean | undefined | null)[]): string {
  return classes.filter(Boolean).join(' ');
}

/**
 * Returns color category string given a suitability score (0 - 100)
 */
export function getScoreCategory(score: number): 'optimal' | 'moderate' | 'critical' {
  if (score >= 75) return 'optimal';
  if (score >= 50) return 'moderate';
  return 'critical';
}
