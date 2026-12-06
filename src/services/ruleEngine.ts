/**
 * ruleEngine.ts
 *
 * Local rule-based assessment engine implementation.
 * Uses:
 *  - src/data/ingredientSynonyms.json for multi-script, multi-language normalization
 *  - src/data/conditionRules.json for clinical condition risks, allergen flags, and guardrails
 *  - src/config/assessmentConstants.ts for verdict thresholds
 */

import synonymsData from '../data/ingredientSynonyms.json';
import conditionRulesData from '../data/conditionRules.json';
import { getVerdictForScore } from '../config/assessmentConstants';
import type { ClinicalProfile } from './profile';
import type { IngredientItem, NutritionTable } from '../ocr/extractIngredients';
import type {
  AssessmentInput,
  AssessmentResult,
  IngredientAssessment,
  AllergenFlag,
  NutritionGuardrail,
  RiskLevel,
} from './assessment';

// ---------------------------------------------------------------------------
// Type definitions for internal rule files
// ---------------------------------------------------------------------------

interface SynonymEntry {
  canonical: string;
  synonyms: string[];
  translations: {
    en: string[];
    hi: string[];
    ar: string[];
  };
  category: string;
}

interface ConditionRiskDetail {
  riskLevel: 'low' | 'moderate' | 'high';
  reasons: string[];
  source: string;
}

interface IngredientRule {
  canonical: string;
  conditionRisks: Record<string, ConditionRiskDetail | undefined>;
}

interface AllergenRule {
  allergyId: string;
  canonicalIngredients: string[];
  riskLevel: 'high' | 'critical';
  reason: string;
  source: string;
}

interface DietaryRule {
  restrictionId: string;
  flaggedCanonicals: string[];
  reason: string;
  source: string;
}

interface NutritionGuardrailRule {
  nutrient: string;
  unit: string;
  applicableConditions: string[];
  applicableDietaryRestrictions: string[];
  servingThresholdMax: number;
  per100ThresholdMax: number;
  severity: 'moderate' | 'high' | 'critical';
  label: string;
  reason: string;
  source: string;
}

interface ConditionRulesFile {
  ingredientRules: IngredientRule[];
  allergenRules: AllergenRule[];
  dietaryRules: DietaryRule[];
  nutritionGuardrailRules: NutritionGuardrailRule[];
}

const synonymsList = synonymsData as SynonymEntry[];
const rules = conditionRulesData as unknown as ConditionRulesFile;

// Build lookup dictionary for O(1) canonical matching
// normalized term -> canonical name
const synonymLookup = new Map<string, string>();

function cleanTerm(text: string): string {
  return text
    .toLowerCase()
    .replace(/[()[\]{},;.:%]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

for (const entry of synonymsList) {
  synonymLookup.set(cleanTerm(entry.canonical), entry.canonical);
  for (const syn of entry.synonyms) {
    synonymLookup.set(cleanTerm(syn), entry.canonical);
  }
  for (const lang of ['en', 'hi', 'ar'] as const) {
    for (const t of entry.translations[lang] || []) {
      synonymLookup.set(cleanTerm(t), entry.canonical);
    }
  }
}

// ---------------------------------------------------------------------------
// Normalization
// ---------------------------------------------------------------------------

export function normalizeIngredient(rawText: string): { canonical: string; isMatched: boolean } {
  const cleaned = cleanTerm(rawText);

  if (!cleaned) {
    return { canonical: 'unknown', isMatched: false };
  }

  if (synonymLookup.has(cleaned)) {
    return { canonical: synonymLookup.get(cleaned)!, isMatched: true };
  }

  let bestMatch: string | null = null;
  let bestMatchLen = 0;
  const paddedCleaned = ` ${cleaned} `;

  for (const [key, canonical] of synonymLookup.entries()) {
    if (key.length >= 3 && paddedCleaned.includes(` ${key} `)) {
      if (key.length > bestMatchLen) {
        bestMatch = canonical;
        bestMatchLen = key.length;
      }
    }
  }

  if (bestMatch) {
    return { canonical: bestMatch, isMatched: true };
  }

  return { canonical: 'unknown', isMatched: false };
}

// ---------------------------------------------------------------------------
// Rule Evaluation
// ---------------------------------------------------------------------------

export function runRuleEngine(
  input: AssessmentInput | (IngredientItem | string)[],
  profile: ClinicalProfile | null
): AssessmentResult {
  let rawIngredients: (IngredientItem | string)[] = [];
  let nutrition: NutritionTable | null = null;
  let overallOcrConfidence: number | null = null;

  if (Array.isArray(input)) {
    rawIngredients = input;
  } else {
    rawIngredients = input.ingredients || [];
    nutrition = input.nutrition || null;
    overallOcrConfidence = input.overallOcrConfidence ?? null;
  }

  const userConditions = new Set(profile?.conditions || []);
  const userAllergies = new Set(profile?.allergies || []);
  const userDiet = new Set(profile?.dietaryRestrictions || []);

  const perIngredient: IngredientAssessment[] = [];
  const synonymMap: Record<string, string> = {};
  const allergenFlags: AllergenFlag[] = [];
  const guardrails: NutritionGuardrail[] = [];

  let matchedCount = 0;
  let ocrConfidenceSum = 0;
  let ocrConfidenceCount = 0;

  // Flatten nested IngredientItem children if any
  const flatItems: {
    original: string;
    confidence?: number | null;
    canonicalName?: string;
  }[] = [];

  function collectItems(items: (IngredientItem | string)[]) {
    for (const it of items) {
      if (typeof it === 'string') {
        flatItems.push({ original: it, confidence: null });
      } else {
        flatItems.push({
          original: it.name,
          confidence: it.confidence,
          canonicalName: it.canonicalName,
        });
        if (it.children && it.children.length > 0) {
          collectItems(it.children);
        }
      }
    }
  }
  collectItems(rawIngredients);

  // 1. Process each ingredient
  for (const item of flatItems) {
    const originalText = item.original.trim();
    if (!originalText) continue;

    let canonical: string;
    let isMatched: boolean;

    if (item.canonicalName && item.canonicalName !== 'unknown') {
      canonical = item.canonicalName;
      isMatched = true;
    } else if (item.canonicalName === 'unknown') {
      canonical = 'unknown';
      isMatched = false;
    } else {
      const norm = normalizeIngredient(originalText);
      canonical = norm.canonical;
      isMatched = norm.isMatched;
    }

    synonymMap[originalText] = canonical;

    if (isMatched) {
      matchedCount++;
    }

    if (item.confidence !== undefined && item.confidence !== null) {
      ocrConfidenceSum += item.confidence;
      ocrConfidenceCount++;
    }

    // Check condition risks
    const reasons: string[] = [];
    const sources: string[] = [];
    let ingredientRisk: RiskLevel = isMatched ? 'safe' : 'unknown';

    if (isMatched) {
      const rule = rules.ingredientRules.find((r) => r.canonical === canonical);
      if (rule) {
        for (const [cond, risk] of Object.entries(rule.conditionRisks)) {
          if (!risk) continue;
          if (userConditions.has(cond)) {
            reasons.push(...risk.reasons);
            sources.push(risk.source);

            // Escalate risk level
            if (risk.riskLevel === 'high') {
              ingredientRisk = 'high';
            } else if (risk.riskLevel === 'moderate' && ingredientRisk !== 'high') {
              ingredientRisk = 'moderate';
            } else if (risk.riskLevel === 'low' && ingredientRisk === 'safe') {
              ingredientRisk = 'low';
            }
          }
        }
      }

      // Check dietary restriction conflicts
      for (const dietRule of rules.dietaryRules) {
        if (userDiet.has(dietRule.restrictionId) && dietRule.flaggedCanonicals.includes(canonical)) {
          reasons.push(dietRule.reason);
          sources.push(dietRule.source);
          if (ingredientRisk !== 'high') {
            ingredientRisk = 'high';
          }
        }
      }
    }

    perIngredient.push({
      original: originalText,
      canonical,
      riskLevel: ingredientRisk,
      reasons: Array.from(new Set(reasons)),
      source: Array.from(new Set(sources)).join('; '),
      confidence: item.confidence,
    });
  }

  // 2. Check allergen rules
  for (const allergenRule of rules.allergenRules) {
    if (userAllergies.has(allergenRule.allergyId)) {
      for (const ing of perIngredient) {
        if (allergenRule.canonicalIngredients.includes(ing.canonical)) {
          // Escalate ingredient to high/critical
          ing.riskLevel = allergenRule.riskLevel;
          ing.reasons.push(allergenRule.reason);
          if (!ing.source.includes(allergenRule.source)) {
            ing.source = ing.source ? `${ing.source}; ${allergenRule.source}` : allergenRule.source;
          }

          // Register flag if not already added for this allergen
          if (!allergenFlags.some((f) => f.allergenId === allergenRule.allergyId && f.matchedIngredient === ing.original)) {
            allergenFlags.push({
              allergenId: allergenRule.allergyId,
              allergenLabel: allergenRule.allergyId,
              matchedIngredient: ing.original,
              riskLevel: allergenRule.riskLevel,
              reason: allergenRule.reason,
              source: allergenRule.source,
            });
          }
        }
      }
    }
  }

  // 3. Nutrition Guardrails derivation
  if (nutrition) {
    for (const gRule of rules.nutritionGuardrailRules) {
      // Check applicability to user's conditions or dietary restrictions
      const conditionMatches = gRule.applicableConditions.some((c) => userConditions.has(c));
      const dietMatches = gRule.applicableDietaryRestrictions.some((d) => userDiet.has(d));

      if (conditionMatches || dietMatches) {
        const nutrientKey = gRule.nutrient as keyof NutritionTable;
        const entry = nutrition[nutrientKey];
        if (entry && typeof entry.value === 'number') {
          const threshold =
            entry.per === 'per100' ? gRule.per100ThresholdMax : gRule.servingThresholdMax;

          if (entry.value > threshold) {
            guardrails.push({
              nutrient: gRule.nutrient,
              label: gRule.label,
              foundValue: entry.value,
              unit: entry.unit || gRule.unit,
              thresholdMax: threshold,
              per: entry.per || 'unspecified',
              severity: gRule.severity,
              reason: gRule.reason,
              source: gRule.source,
            });
          }
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // Scoring Algorithm
  // -------------------------------------------------------------------------
  // Base score = 100
  // Deductions:
  //   - Allergen flag: -40 per flag (safety critical)
  //   - Ingredient high risk: -25 each
  //   - Ingredient moderate risk: -12 each
  //   - Ingredient low risk: -5 each
  //   - Guardrail triggered: -20 (high) or -10 (moderate)
  //
  // Unpersonalized profile (no conditions/allergies):
  // Score stays 100 unless general safety/diet triggers apply.
  let calculatedScore = 100;

  for (const flag of allergenFlags) {
    calculatedScore -= flag.riskLevel === 'critical' ? 50 : 40;
  }

  for (const ing of perIngredient) {
    if (ing.riskLevel === 'high') {
      calculatedScore -= 25;
    } else if (ing.riskLevel === 'moderate') {
      calculatedScore -= 12;
    } else if (ing.riskLevel === 'low') {
      calculatedScore -= 5;
    }
  }

  for (const g of guardrails) {
    calculatedScore -= g.severity === 'high' ? 20 : 10;
  }

  calculatedScore = Math.max(0, Math.min(100, calculatedScore));

  // -------------------------------------------------------------------------
  // Confidence Calculation
  // -------------------------------------------------------------------------
  // Assessment confidence drops if:
  //  1. OCR confidence is low
  //  2. A large portion of ingredients are unrecognized (unmatched "unknown")
  const totalCount = flatItems.length;
  const matchRatio = totalCount > 0 ? matchedCount / totalCount : 0.5;

  let meanOcr = 85; // default plausible OCR quality if no OCR data attached
  if (ocrConfidenceCount > 0) {
    meanOcr = ocrConfidenceSum / ocrConfidenceCount;
  } else if (overallOcrConfidence !== null && overallOcrConfidence !== undefined) {
    meanOcr = overallOcrConfidence;
  }

  // Weighted calculation: 60% taxonomy match coverage + 40% OCR quality
  let assessmentConfidence = Math.round(matchRatio * 60 + (meanOcr / 100) * 40);
  assessmentConfidence = Math.max(10, Math.min(99, assessmentConfidence));

  const verdict = getVerdictForScore(calculatedScore);

  return {
    score: calculatedScore,
    confidence: assessmentConfidence,
    verdict,
    allergenFlags,
    perIngredient,
    synonymMap,
    guardrails,
  };
}
