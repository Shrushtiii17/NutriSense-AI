/**
 * src/types/nlp.ts
 *
 * Types for AI-powered NLP ingredient recognition in NutriSense AI.
 */

export interface RecognizedIngredient {
  /** Raw ingredient text segment or fragment extracted from the label */
  originalText: string;
  /**
   * Standardized canonical ingredient name matching our reference dictionary
   * (src/data/ingredientSynonyms.json), or "unknown" if unrecognized or uncertain.
   */
  canonicalName: string;
  /**
   * Additive code (INS or E number) if detected (e.g. "INS 621", "E322", "INS 500(ii)"),
   * or null if not applicable.
   */
  additiveCode?: string | null;
  /** Confidence score between 0 and 100 for this recognition */
  confidence: number;
  /** True if the ingredient identification is ambiguous, low-confidence, or uncertain */
  isUncertain: boolean;
}

export interface NlpRecognitionResult {
  /** List of recognized, corrected, and standardized ingredients */
  ingredients: RecognizedIngredient[];
  /** The raw input text provided to the NLP service */
  rawText: string;
  /** Whether the recognition was performed by Gemini or local fallback */
  source: 'gemini' | 'fallback';
  /** Optional error or warning message (e.g. if fallback was used) */
  error?: string;
}
