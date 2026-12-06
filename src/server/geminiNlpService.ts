/**
 * src/server/geminiNlpService.ts
 *
 * Backend NLP service powered by Google Gemini API (@google/genai SDK).
 *
 * Responsibilities:
 *  1. Corrects likely OCR spelling errors.
 *  2. Splits combined or fragmented ingredient names.
 *  3. Identifies additive codes (INS / E numbers).
 *  4. Standardizes synonyms to canonical ingredient names from src/data/ingredientSynonyms.json.
 *  5. Strictly marks uncertain or non-dictionary items as "unknown".
 *  6. Returns structured JSON adhering to the RecognizedIngredient interface.
 *
 * Security:
 *  - Runs strictly in backend/Node environment.
 *  - Reads GEMINI_API_KEY from process.env, never exposed to client-side bundle.
 */

import { GoogleGenAI, Type } from '@google/genai';
import synonymsData from '../data/ingredientSynonyms.json';
import type { RecognizedIngredient, NlpRecognitionResult } from '../types/nlp';
import { recognizeWithFallback } from './fallbackNlp';

export interface SynonymEntry {
  canonical: string;
  synonyms: string[];
  translations: {
    en: string[];
    hi: string[];
    ar: string[];
  };
  category: string;
}

const synonymsList = synonymsData as SynonymEntry[];
export const CANONICAL_INGREDIENTS = new Set<string>(synonymsList.map((s) => s.canonical));

/**
 * Builds human-readable dictionary reference for the LLM prompt.
 */
export function buildDictionaryPromptContext(): string {
  return synonymsList
    .map((entry) => {
      const allSynonyms = Array.from(
        new Set([
          ...entry.synonyms,
          ...(entry.translations.en || []),
          ...(entry.translations.hi || []),
          ...(entry.translations.ar || []),
        ])
      ).slice(0, 10);
      return `- Canonical: "${entry.canonical}" (Category: ${entry.category})\n  Known synonyms/codes: ${allSynonyms.join(', ')}`;
    })
    .join('\n');
}

/**
 * Structured schema definition for Gemini's response.
 */
export const ingredientRecognitionSchema = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      originalText: {
        type: Type.STRING,
        description: 'The raw or split ingredient text segment as extracted from the label',
      },
      canonicalName: {
        type: Type.STRING,
        description:
          'Exact canonical ingredient name from the Reference Dictionary, or "unknown" if not in the dictionary or uncertain',
      },
      additiveCode: {
        type: Type.STRING,
        description:
          'Detected INS or E additive code (e.g. "INS 621", "E322", "INS 500(ii)"), or null if none',
        nullable: true,
      },
      confidence: {
        type: Type.NUMBER,
        description: 'Recognition confidence score between 0 and 100',
      },
      isUncertain: {
        type: Type.BOOLEAN,
        description: 'True if uncertain, ambiguous, or could not be mapped to the dictionary',
      },
    },
    required: ['originalText', 'canonicalName', 'confidence', 'isUncertain'],
  },
};

/**
 * Builds the system instruction prompt with the reference dictionary and strict constraints.
 */
export function buildSystemInstruction(): string {
  const dictionaryText = buildDictionaryPromptContext();

  return `You are an expert food science NLP recognition engine for NutriSense AI.
Your role is to analyze raw OCR ingredient text extracted from food product labels and produce a standardized, structured JSON array of ingredients.

Reference Dictionary of Allowed Canonical Ingredients:
${dictionaryText}

Strict Operating Rules:
1. OCR Spelling Correction:
   - Identify and correct OCR typos, character swaps, and misspellings (e.g., "sugr" -> "Sugar", "palmolin" -> "Palmolein Oil", "soduim chlorid" -> "Salt", "maida" -> "Wheat Flour", "baking sda" -> "Sodium Bicarbonate").
2. Splitting Combined or Fragmented Ingredients:
   - Split compound, comma-separated, semicolon-separated, or bracketed ingredient strings into separate, individual ingredient items.
   - For example: "Contains Wheat Flour, Sugar, Palm Oil and Salt" must be split into four distinct items.
   - Expand bracketed additives, e.g. "Emulsifier (Soy Lecithin, INS 322)" should yield items for "Emulsifier", "Soy Lecithin", and "INS 322".
3. Additive Code Recognition:
   - Recognize INS and E additive numbers (e.g., "INS 621", "E621", "INS 322", "E322", "INS 500(ii)", "E500", "INS 330", "E330", "INS 508", "E508", "INS 220-228", "E223").
   - Populate "additiveCode" with the formatted code (e.g. "INS 621").
   - Map it to its canonical name if known in the reference dictionary (e.g. INS 621 -> Monosodium Glutamate, INS 322 -> Soy Lecithin, INS 500 -> Sodium Bicarbonate, INS 330 -> Citric Acid, INS 508 -> Potassium Chloride, INS 223 -> Sulphites).
4. Standardize to Reference Dictionary:
   - Map every recognized ingredient to its EXACT canonical name matching one of the canonicals in the Reference Dictionary.
5. Strict Uncertainty Enforcement:
   - NEVER guess or invent an ingredient when uncertain.
   - If an ingredient is not in the Reference Dictionary (e.g. "Dragon Fruit", "Vanilla Extract", "Cocoa Butter", or an unknown chemical), you MUST set "canonicalName": "unknown" and "isUncertain": true.
   - If a segment is an OCR artifact or noisy text (e.g., "123#@", "xpqr"), set "canonicalName": "unknown", "isUncertain": true, and "confidence": 20.
6. Return a valid JSON array conforming to the schema.`;
}

export interface GeminiNlpOptions {
  /** Override API key (defaults to process.env.GEMINI_API_KEY) */
  apiKey?: string;
  /** Override model name (defaults to process.env.GEMINI_MODEL || 'gemini-2.5-flash') */
  model?: string;
  /** Mock or custom GoogleGenAI client instance for testing */
  aiClient?: any;
}

/**
 * Sanitizes and validates the raw JSON items returned by the LLM.
 * Strictly guarantees that canonicalName is either in CANONICAL_INGREDIENTS or "unknown".
 */
export function sanitizeNlpIngredients(items: any[]): RecognizedIngredient[] {
  if (!Array.isArray(items)) return [];

  return items.map((item) => {
    const rawText = String(item.originalText || item.name || '').trim();
    let canonical = String(item.canonicalName || 'unknown').trim();
    const isKnownCanonical = CANONICAL_INGREDIENTS.has(canonical);

    // Enforce Rule 5: If not in reference dictionary, force to "unknown"
    if (!isKnownCanonical) {
      canonical = 'unknown';
    }

    let confidence = typeof item.confidence === 'number' ? item.confidence : 80;
    if (confidence <= 1.0 && confidence > 0) {
      confidence = Math.round(confidence * 100);
    }
    confidence = Math.max(0, Math.min(100, confidence));

    const isUncertain =
      item.isUncertain === true || canonical === 'unknown' || confidence < 50;

    const additiveCode =
      typeof item.additiveCode === 'string' && item.additiveCode.trim().length > 0
        ? item.additiveCode.trim()
        : null;

    return {
      originalText: rawText || canonical,
      canonicalName: canonical,
      additiveCode,
      confidence,
      isUncertain,
    };
  });
}

/**
 * Performs AI-powered ingredient recognition on raw OCR text using Gemini.
 *
 * If Gemini API is unconfigured or encounters an error, falls back safely to
 * deterministic local dictionary matching without breaking downstream workflows.
 */
export async function recognizeIngredientsWithGemini(
  rawText: string,
  options?: GeminiNlpOptions
): Promise<NlpRecognitionResult> {
  const trimmed = rawText?.trim() || '';
  if (!trimmed) {
    return {
      ingredients: [],
      rawText: '',
      source: 'gemini',
    };
  }

  const apiKey = options?.apiKey || process.env.GEMINI_API_KEY;

  // If no API key and no custom client provided, use deterministic fallback
  if (!apiKey && !options?.aiClient) {
    return recognizeWithFallback(
      trimmed,
      'GEMINI_API_KEY is not configured on the backend. Using local dictionary fallback.'
    );
  }

  try {
    const ai = options?.aiClient || new GoogleGenAI({ apiKey: apiKey! });
    const modelName = options?.model || process.env.GEMINI_MODEL || 'gemini-2.5-flash';

    const response = await ai.models.generateContent({
      model: modelName,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `Recognize, clean, split, and standardize ingredients from this raw label text:\n\n${trimmed}`,
            },
          ],
        },
      ],
      config: {
        systemInstruction: buildSystemInstruction(),
        responseMimeType: 'application/json',
        responseSchema: ingredientRecognitionSchema,
        temperature: 0.1,
      },
    });

    const responseText = response.text || '';
    if (!responseText.trim()) {
      return recognizeWithFallback(trimmed, 'Gemini returned an empty response.');
    }

    // Parse JSON safely, handling potential markdown wrappers
    const cleanedJson = responseText
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    const parsed = JSON.parse(cleanedJson);
    const sanitized = sanitizeNlpIngredients(parsed);

    return {
      ingredients: sanitized,
      rawText: trimmed,
      source: 'gemini',
    };
  } catch (err: any) {
    const errorMessage = err?.message || 'Error occurred during Gemini NLP recognition.';
    console.warn('[Gemini NLP Service] Falling back to local dictionary:', errorMessage);
    return recognizeWithFallback(trimmed, errorMessage);
  }
}
