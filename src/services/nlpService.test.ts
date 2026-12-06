/**
 * src/services/nlpService.test.ts
 *
 * Tests for frontend client NLP service and ingredient conversion.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { recognizeIngredients, nlpResultToIngredientItems } from './nlpService';
import type { NlpRecognitionResult } from '../types/nlp';

describe('Frontend NLP Client Service', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('returns empty ingredients immediately for empty or blank input', async () => {
    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy;

    const res = await recognizeIngredients('   ');
    expect(res.ingredients).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('calls backend API and returns recognized ingredients on success', async () => {
    const mockApiResponse: NlpRecognitionResult = {
      ingredients: [
        {
          originalText: 'Wheat Flour',
          canonicalName: 'Wheat Flour',
          additiveCode: null,
          confidence: 96,
          isUncertain: false,
        },
        {
          originalText: 'INS 621',
          canonicalName: 'Monosodium Glutamate',
          additiveCode: 'INS 621',
          confidence: 98,
          isUncertain: false,
        },
      ],
      rawText: 'Wheat Flour, INS 621',
      source: 'gemini',
    };

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({ success: true, ...mockApiResponse }),
    });

    const res = await recognizeIngredients('Wheat Flour, INS 621');
    expect(res.source).toBe('gemini');
    expect(res.ingredients).toHaveLength(2);
    expect(res.ingredients[0].canonicalName).toBe('Wheat Flour');
    expect(res.ingredients[1].additiveCode).toBe('INS 621');
  });

  it('falls back to local dictionary matching when backend fetch fails', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('Network error (backend offline)'));

    const res = await recognizeIngredients('Sugar, Palmolein Oil');
    expect(res.source).toBe('fallback');
    expect(res.ingredients.length).toBeGreaterThan(0);
    expect(res.ingredients.some((i) => i.canonicalName === 'Sugar')).toBe(true);
  });

  it('transforms NLP recognition result into IngredientItem objects', () => {
    const nlpResult: NlpRecognitionResult = {
      ingredients: [
        {
          originalText: 'Maida (Wheat Flour)',
          canonicalName: 'Wheat Flour',
          additiveCode: null,
          confidence: 95,
          isUncertain: false,
        },
        {
          originalText: 'Emulsifier E322',
          canonicalName: 'Soy Lecithin',
          additiveCode: 'E322',
          confidence: 92,
          isUncertain: false,
        },
      ],
      rawText: 'Maida, E322',
      source: 'gemini',
    };

    const items = nlpResultToIngredientItems(nlpResult);

    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      name: 'Maida (Wheat Flour)',
      canonicalName: 'Wheat Flour',
      additiveCode: null,
      confidence: 95,
      isUncertain: false,
      children: [],
    });
    expect(items[1]).toMatchObject({
      name: 'Emulsifier E322',
      canonicalName: 'Soy Lecithin',
      additiveCode: 'E322',
      confidence: 92,
      isUncertain: false,
      children: [],
    });
  });
});
