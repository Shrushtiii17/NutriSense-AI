/**
 * src/server/fallbackNlp.ts
 *
 * Deterministic local fallback for ingredient recognition when Gemini API
 * is unconfigured, unreachable, or offline.
 *
 * Uses the reference dictionary (src/data/ingredientSynonyms.json) to split
 * ingredients, detect additive codes, and standardize canonical names.
 */

import synonymsData from '../data/ingredientSynonyms.json';
import type { RecognizedIngredient, NlpRecognitionResult } from '../types/nlp';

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

const synonymsList = synonymsData as SynonymEntry[];
const canonicalSet = new Set(synonymsList.map((s) => s.canonical));

function cleanTerm(text: string): string {
  return text
    .toLowerCase()
    .replace(/[()[\]{},;.:%]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Build dictionary lookup
const synonymLookup = new Map<string, string>();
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

/**
 * Extracts INS or E additive code if present in the text (e.g. "INS 621", "E322", "INS 500(ii)").
 */
export function extractAdditiveCode(text: string): string | null {
  const match = text.match(/\b(INS|E)[-\s]?(\d{3,4}(?:\([a-z0-9ivx]+\)|[a-z0-9ivx]+)?)(?!\w)/i);
  if (!match) return null;
  return `${match[1].toUpperCase()} ${match[2]}`.trim();
}

/**
 * Standardizes an ingredient name against the reference dictionary.
 * Never guesses when uncertain: returns "unknown" if not matched.
 */
export function matchCanonical(text: string): { canonical: string; isMatched: boolean } {
  const cleaned = cleanTerm(text);
  if (!cleaned) return { canonical: 'unknown', isMatched: false };

  // 1. Direct match
  if (synonymLookup.has(cleaned)) {
    return { canonical: synonymLookup.get(cleaned)!, isMatched: true };
  }

  // 2. Whole-word / phrase match
  let bestMatch: string | null = null;
  let bestMatchLen = 0;
  const padded = ` ${cleaned} `;

  for (const [key, canonical] of synonymLookup.entries()) {
    if (key.length >= 3 && padded.includes(` ${key} `)) {
      if (key.length > bestMatchLen) {
        bestMatch = canonical;
        bestMatchLen = key.length;
      }
    }
  }

  if (bestMatch && canonicalSet.has(bestMatch)) {
    return { canonical: bestMatch, isMatched: true };
  }

  return { canonical: 'unknown', isMatched: false };
}

/**
 * Splits raw OCR ingredient text into candidate tokens.
 */
export function splitIngredientTokens(rawText: string): string[] {
  // Strip common leading labels like "Ingredients:" or "المكونات:" or "सामग्री:"
  const stripped = rawText
    .replace(/^(?:ingredients?|ingredients\s*list|contains|सामग्री|المكونات)\s*[:：\-]/i, '')
    .trim();

  // Split on commas, semicolons, Arabic commas (،), bullets, or newlines
  const tokens = stripped
    .split(/[,;،•\n\r]+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0);

  return tokens;
}

/**
 * Performs local deterministic ingredient recognition as a fallback.
 */
export function recognizeWithFallback(rawText: string, errorMessage?: string): NlpRecognitionResult {
  const tokens = splitIngredientTokens(rawText);
  const recognized: RecognizedIngredient[] = [];

  for (const token of tokens) {
    const additiveCode = extractAdditiveCode(token);
    const { canonical, isMatched } = matchCanonical(token);

    recognized.push({
      originalText: token,
      canonicalName: isMatched ? canonical : 'unknown',
      additiveCode: additiveCode || null,
      confidence: isMatched ? 85 : 30,
      isUncertain: !isMatched,
    });
  }

  return {
    ingredients: recognized,
    rawText,
    source: 'fallback',
    error: errorMessage,
  };
}
