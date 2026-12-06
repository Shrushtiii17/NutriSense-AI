/**
 * src/server/geminiNlpService.test.ts
 *
 * Tests for Gemini AI-powered ingredient recognition NLP service.
 * All tests use mocked AI responses and DO NOT require a real API key or network connection.
 */

import { describe, it, expect, vi } from 'vitest';
import {
  recognizeIngredientsWithGemini,
  sanitizeNlpIngredients,
  buildSystemInstruction,
  CANONICAL_INGREDIENTS,
} from './geminiNlpService';
import { extractAdditiveCode, matchCanonical } from './fallbackNlp';
import { runRuleEngine } from '../services/ruleEngine';
import { nlpResultToIngredientItems } from '../services/nlpService';
import type { ClinicalProfile } from '../services/profile';

// Mock helper to simulate GoogleGenAI client with custom JSON responses
function createMockAiClient(mockedJsonResponse: any) {
  return {
    models: {
      generateContent: vi.fn().mockResolvedValue({
        text: typeof mockedJsonResponse === 'string'
          ? mockedJsonResponse
          : JSON.stringify(mockedJsonResponse),
      }),
    },
  };
}

describe('Gemini NLP Ingredient Recognition Service', () => {
  it('includes the complete canonical reference dictionary in the system instruction', () => {
    const instruction = buildSystemInstruction();
    expect(instruction).toContain('Reference Dictionary of Allowed Canonical Ingredients');
    for (const canonical of CANONICAL_INGREDIENTS) {
      expect(instruction).toContain(canonical);
    }
  });

  describe('Spelling correction, splitting, and additive code recognition', () => {
    it('corrects likely OCR spelling errors into canonical names', async () => {
      const mockAi = createMockAiClient([
        {
          originalText: 'sugr',
          canonicalName: 'Sugar',
          additiveCode: null,
          confidence: 94,
          isUncertain: false,
        },
        {
          originalText: 'palmolin oyl',
          canonicalName: 'Palmolein Oil',
          additiveCode: null,
          confidence: 90,
          isUncertain: false,
        },
      ]);

      const result = await recognizeIngredientsWithGemini('sugr, palmolin oyl', {
        aiClient: mockAi,
      });

      expect(result.source).toBe('gemini');
      expect(result.ingredients).toHaveLength(2);
      expect(result.ingredients[0].canonicalName).toBe('Sugar');
      expect(result.ingredients[1].canonicalName).toBe('Palmolein Oil');
    });

    it('splits combined or fragmented ingredient names into discrete items', async () => {
      const mockAi = createMockAiClient([
        {
          originalText: 'Wheat Flour',
          canonicalName: 'Wheat Flour',
          additiveCode: null,
          confidence: 96,
          isUncertain: false,
        },
        {
          originalText: 'Sugar',
          canonicalName: 'Sugar',
          additiveCode: null,
          confidence: 98,
          isUncertain: false,
        },
        {
          originalText: 'Salt',
          canonicalName: 'Salt',
          additiveCode: null,
          confidence: 95,
          isUncertain: false,
        },
      ]);

      const result = await recognizeIngredientsWithGemini('Contains Wheat Flour, Sugar and Salt', {
        aiClient: mockAi,
      });

      expect(result.ingredients).toHaveLength(3);
      expect(result.ingredients.map((i) => i.canonicalName)).toEqual([
        'Wheat Flour',
        'Sugar',
        'Salt',
      ]);
    });

    it('identifies additive codes (INS and E numbers) with standardized codes', async () => {
      const mockAi = createMockAiClient([
        {
          originalText: 'Flavor Enhancer (INS 621)',
          canonicalName: 'Monosodium Glutamate',
          additiveCode: 'INS 621',
          confidence: 96,
          isUncertain: false,
        },
        {
          originalText: 'Emulsifier E322',
          canonicalName: 'Soy Lecithin',
          additiveCode: 'E322',
          confidence: 95,
          isUncertain: false,
        },
        {
          originalText: 'Raising Agent INS 500(ii)',
          canonicalName: 'Sodium Bicarbonate',
          additiveCode: 'INS 500(ii)',
          confidence: 92,
          isUncertain: false,
        },
      ]);

      const result = await recognizeIngredientsWithGemini('INS 621, E322, INS 500(ii)', {
        aiClient: mockAi,
      });

      expect(result.ingredients).toHaveLength(3);
      expect(result.ingredients[0]).toMatchObject({
        canonicalName: 'Monosodium Glutamate',
        additiveCode: 'INS 621',
        isUncertain: false,
      });
      expect(result.ingredients[1]).toMatchObject({
        canonicalName: 'Soy Lecithin',
        additiveCode: 'E322',
        isUncertain: false,
      });
      expect(result.ingredients[2]).toMatchObject({
        canonicalName: 'Sodium Bicarbonate',
        additiveCode: 'INS 500(ii)',
        isUncertain: false,
      });
    });

    it('standardizes regional and multi-lingual synonyms to canonical dictionary names', async () => {
      const mockAi = createMockAiClient([
        {
          originalText: 'Maida',
          canonicalName: 'Wheat Flour',
          additiveCode: null,
          confidence: 98,
          isUncertain: false,
        },
        {
          originalText: 'Baking Soda',
          canonicalName: 'Sodium Bicarbonate',
          additiveCode: null,
          confidence: 97,
          isUncertain: false,
        },
        {
          originalText: 'गुड़',
          canonicalName: 'Jaggery',
          additiveCode: null,
          confidence: 95,
          isUncertain: false,
        },
      ]);

      const result = await recognizeIngredientsWithGemini('Maida, Baking Soda, गुड़', {
        aiClient: mockAi,
      });

      expect(result.ingredients[0].canonicalName).toBe('Wheat Flour');
      expect(result.ingredients[1].canonicalName).toBe('Sodium Bicarbonate');
      expect(result.ingredients[2].canonicalName).toBe('Jaggery');
    });
  });

  describe('Uncertainty enforcement (Never guess)', () => {
    it('marks unrecognized ingredients as "unknown" and flags isUncertain = true', async () => {
      const mockAi = createMockAiClient([
        {
          originalText: 'Dragon Fruit Extract',
          canonicalName: 'unknown',
          additiveCode: null,
          confidence: 30,
          isUncertain: true,
        },
      ]);

      const result = await recognizeIngredientsWithGemini('Dragon Fruit Extract', {
        aiClient: mockAi,
      });

      expect(result.ingredients[0].canonicalName).toBe('unknown');
      expect(result.ingredients[0].isUncertain).toBe(true);
    });

    it('sanitizes and overrides any hallucinated canonical name not in reference dictionary', () => {
      // If LLM hallucinates an ingredient name not in our 16 canonicals
      const unverified = [
        {
          originalText: 'Mystery Seed Oil',
          canonicalName: 'Mysterious Nonexistent Ingredient',
          confidence: 90,
          isUncertain: false,
        },
      ];

      const sanitized = sanitizeNlpIngredients(unverified);

      expect(sanitized[0].canonicalName).toBe('unknown');
      expect(sanitized[0].isUncertain).toBe(true);
    });
  });

  describe('Fallback behavior when Gemini API is unconfigured or errors', () => {
    it('falls back to deterministic dictionary matching when no API key is present', async () => {
      const originalKey = process.env.GEMINI_API_KEY;
      delete process.env.GEMINI_API_KEY;

      const result = await recognizeIngredientsWithGemini('Sugar, Salt, INS 621');

      expect(result.source).toBe('fallback');
      expect(result.ingredients.length).toBeGreaterThan(0);
      expect(result.ingredients.some((i) => i.canonicalName === 'Sugar')).toBe(true);
      expect(result.ingredients.some((i) => i.canonicalName === 'Salt')).toBe(true);

      process.env.GEMINI_API_KEY = originalKey;
    });

    it('falls back to local parsing if Gemini throws a network or quota error', async () => {
      const failingAi = {
        models: {
          generateContent: vi.fn().mockRejectedValue(new Error('Quota exceeded 429')),
        },
      };

      const result = await recognizeIngredientsWithGemini('Wheat Flour, Sugar', {
        aiClient: failingAi,
      });

      expect(result.source).toBe('fallback');
      expect(result.error).toContain('Quota exceeded');
      expect(result.ingredients.length).toBe(2);
      expect(result.ingredients[0].canonicalName).toBe('Wheat Flour');
      expect(result.ingredients[1].canonicalName).toBe('Sugar');
    });

    it('extracts additive codes in fallback mode correctly', () => {
      expect(extractAdditiveCode('INS 621')).toBe('INS 621');
      expect(extractAdditiveCode('Emulsifier (E322)')).toBe('E 322');
      expect(extractAdditiveCode('INS 500(ii)')).toBe('INS 500(ii)');
      expect(extractAdditiveCode('Pure cane sugar')).toBeNull();
    });

    it('matches canonicals in fallback mode without guessing unknown terms', () => {
      expect(matchCanonical('Maida').canonical).toBe('Wheat Flour');
      expect(matchCanonical('Refined Sugar').canonical).toBe('Sugar');
      expect(matchCanonical('Unknown Herb 123').canonical).toBe('unknown');
    });
  });

  describe('Integration with downstream rule engine for clinical suitability', () => {
    const diabeticProfile: ClinicalProfile = {
      userId: 'test-user',
      name: 'Test Diabetic User',
      isSkipped: false,
      consentGiven: true,
      updatedAt: new Date().toISOString(),
      conditions: ['t2d'],
      allergies: ['peanuts'],
      dietaryRestrictions: [],
    };

    it('feeds AI-recognized ingredients into runRuleEngine() for clinical risk evaluation', async () => {
      const mockAi = createMockAiClient([
        {
          originalText: 'Suger (typo in label)',
          canonicalName: 'Sugar',
          additiveCode: null,
          confidence: 95,
          isUncertain: false,
        },
        {
          originalText: 'Groundnut Paste',
          canonicalName: 'Peanuts',
          additiveCode: null,
          confidence: 96,
          isUncertain: false,
        },
        {
          originalText: 'INS 621 MSG',
          canonicalName: 'Monosodium Glutamate',
          additiveCode: 'INS 621',
          confidence: 98,
          isUncertain: false,
        },
      ]);

      const nlpResult = await recognizeIngredientsWithGemini('Suger, Groundnut Paste, INS 621 MSG', {
        aiClient: mockAi,
      });

      // Transform into items as the UI does
      const items = nlpResultToIngredientItems(nlpResult);

      // Run existing rule engine
      const assessment = runRuleEngine(items, diabeticProfile);

      // Rule engine must flag condition risks and allergen tripwires
      expect(assessment.allergenFlags.length).toBeGreaterThan(0);
      expect(assessment.allergenFlags[0].matchedIngredient).toBe('Groundnut Paste');
      expect(assessment.allergenFlags[0].allergenId).toBe('peanuts');

      const sugarAssessment = assessment.perIngredient.find((i) => i.canonical === 'Sugar');
      expect(sugarAssessment).toBeDefined();
      expect(sugarAssessment?.riskLevel).toBe('high');
      expect(sugarAssessment?.reasons.some((r) => r.toLowerCase().includes('glucose'))).toBe(true);

      // Health risk decisions remain in ruleEngine
      expect(assessment.score).toBeLessThan(70);
    });
  });
});
