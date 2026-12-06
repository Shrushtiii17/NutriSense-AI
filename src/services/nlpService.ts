/**
 * src/services/nlpService.ts
 *
 * Frontend client service for AI-powered ingredient recognition.
 * Communicates with the backend Gemini NLP service via /api/nlp/recognize-ingredients.
 *
 * Security:
 *  - Never uses or bundles any API key in client-side code.
 *  - Requests are delegated to the backend, which holds GEMINI_API_KEY.
 *  - If the backend is unavailable or offline, gracefully falls back to local dictionary matching.
 */

import type { NlpRecognitionResult } from '../types/nlp';
import type { IngredientItem } from '../ocr/extractIngredients';
import { recognizeWithFallback } from '../server/fallbackNlp';

export * from '../types/nlp';

/**
 * Sends raw OCR ingredient text to the backend Gemini NLP service.
 */
export async function recognizeIngredients(rawText: string): Promise<NlpRecognitionResult> {
  const trimmed = rawText?.trim() || '';
  if (!trimmed) {
    return {
      ingredients: [],
      rawText: '',
      source: 'gemini',
    };
  }

  try {
    const response = await fetch('/api/nlp/recognize-ingredients', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ rawText: trimmed }),
    });

    if (!response.ok) {
      throw new Error(`NLP recognition request failed with status ${response.status}`);
    }

    const data = await response.json();
    if (!data.success && !data.ingredients) {
      throw new Error(data.error || 'Unknown error from NLP backend');
    }

    return {
      ingredients: data.ingredients || [],
      rawText: trimmed,
      source: data.source || 'gemini',
      error: data.error,
    };
  } catch (err: any) {
    console.warn('[NLP Service Client] Backend API unreachable, using local fallback:', err?.message);
    return recognizeWithFallback(trimmed, err?.message);
  }
}

/**
 * Transforms an NLP recognition result into IngredientItem objects compatible
 * with scanStore and review page editing.
 */
export function nlpResultToIngredientItems(result: NlpRecognitionResult): IngredientItem[] {
  return result.ingredients.map((item) => ({
    name: item.originalText,
    children: [],
    confidence: item.confidence,
    bbox: null,
    canonicalName: item.canonicalName,
    additiveCode: item.additiveCode,
    isUncertain: item.isUncertain,
  }));
}
