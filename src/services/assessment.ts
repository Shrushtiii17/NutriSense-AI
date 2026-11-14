/**
 * assessment.ts
 *
 * Public assessment contract for NutriSense AI.
 * All frontend screens call only this interface to evaluate scanned ingredients
 * against a user's clinical profile.
 *
 * Can be replaced by a remote API client in the future with zero changes
 * to the consuming UI components.
 */

import type { ClinicalProfile } from './profile';
import type { IngredientItem, NutritionTable } from '../ocr/extractIngredients';
import type { Verdict } from '../config/assessmentConstants';
import { runRuleEngine } from './ruleEngine';

export type RiskLevel = 'safe' | 'low' | 'moderate' | 'high' | 'critical' | 'unknown';

export interface IngredientAssessment {
  /** Original raw text as detected or entered on the label */
  original: string;
  /** Normalized canonical scientific or standard name (or "unknown" if unmatched) */
  canonical: string;
  /** Risk level evaluated for this user profile */
  riskLevel: RiskLevel;
  /** Clinical and dietary rationale statements */
  reasons: string[];
  /** Authoritative clinical sources backing these reasons */
  source: string;
  /** OCR detection confidence (if available) */
  confidence?: number | null;
}

export interface AllergenFlag {
  allergenId: string;
  allergenLabel: string;
  matchedIngredient: string;
  riskLevel: 'high' | 'critical';
  reason: string;
  source: string;
}

export interface NutritionGuardrail {
  nutrient: string;
  label: string;
  foundValue: number;
  unit: string;
  thresholdMax: number;
  per: 'serving' | 'per100' | 'unspecified';
  severity: 'moderate' | 'high' | 'critical';
  reason: string;
  source: string;
}

export interface AssessmentResult {
  /** Overall suitability score (0 to 100) */
  score: number;
  /** Analytical confidence of the assessment (0 to 100) */
  confidence: number;
  /** Categorical suitability recommendation */
  verdict: Verdict;
  /** Allergen tripwire warnings triggered for this user */
  allergenFlags: AllergenFlag[];
  /** Detailed per-ingredient breakdown */
  perIngredient: IngredientAssessment[];
  /** Mapping of original raw ingredient strings to their canonical names */
  synonymMap: Record<string, string>;
  /** Nutrition limits triggered based on parsed nutrition table and profile */
  guardrails: NutritionGuardrail[];
}

export interface AssessmentInput {
  ingredients: (IngredientItem | string)[];
  nutrition?: NutritionTable | null;
  overallOcrConfidence?: number | null;
}

/**
 * Assesses scanned ingredients and nutrition against a user's clinical profile.
 * Delegates to the current engine implementation (src/services/ruleEngine.ts).
 */
export function assess(
  input: AssessmentInput | (IngredientItem | string)[],
  profile: ClinicalProfile | null
): AssessmentResult {
  return runRuleEngine(input, profile);
}
