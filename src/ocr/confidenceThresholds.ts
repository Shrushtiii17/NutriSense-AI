/**
 * confidenceThresholds.ts
 *
 * Shared OCR confidence constants used by both ReviewPage chips and
 * the confidence legend. Change here to update both simultaneously.
 */

/** ≥ CONFIDENCE_HIGH → "High" tier (primary / green dot) */
export const CONFIDENCE_HIGH = 90;

/** ≥ CONFIDENCE_MEDIUM (and < CONFIDENCE_HIGH) → "Medium" tier (secondary / amber dot) */
export const CONFIDENCE_MEDIUM = 70;

/** < CONFIDENCE_MEDIUM → "Low / Flagged" tier (tertiary / red dot) */
// (implicit — anything below CONFIDENCE_MEDIUM)

