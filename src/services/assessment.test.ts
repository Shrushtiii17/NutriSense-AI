import { describe, it, expect } from 'vitest';
import { assess } from './assessment';
import type { ClinicalProfile } from './profile';
import type { IngredientItem, NutritionTable } from '../ocr/extractIngredients';

describe('Assessment & RuleEngine', () => {
  const baseProfile: ClinicalProfile = {
    userId: 'user_1',
    name: 'Sunita Sharma',
    conditions: [],
    allergies: [],
    dietaryRestrictions: [],
    consentGiven: true,
    updatedAt: new Date().toISOString(),
  };

  it('normalizes ingredients across English, Hindi, and Arabic synonyms', () => {
    const ingredients = [
      'गुड़ सत्त (Invert Sugar)',
      'माल्टोडेक्सट्रिन',
      'پامولین تیل (Palmolein)',
      'INS 500(ii)',
      'Some Random Herbal Root 123',
    ];

    const result = assess(ingredients, baseProfile);

    expect(result.synonymMap['गुड़ सत्त (Invert Sugar)']).toBe('Invert Sugar');
    expect(result.synonymMap['माल्टोडेक्सट्रिन']).toBe('Maltodextrin');
    expect(result.synonymMap['INS 500(ii)']).toBe('Sodium Bicarbonate');
    expect(result.synonymMap['Some Random Herbal Root 123']).toBe('unknown');

    const unknownItem = result.perIngredient.find(
      (p) => p.original === 'Some Random Herbal Root 123'
    );
    expect(unknownItem?.canonical).toBe('unknown');
    expect(unknownItem?.riskLevel).toBe('unknown');
  });

  it('gives different suitability scores and verdicts for different clinical profiles on the exact same ingredient list', () => {
    const snackIngredients = [
      'Wheat Flour',
      'Sugar',
      'Palmolein Oil',
      'Salt',
      'High Fructose Corn Syrup',
    ];

    // Profile A: Diabetic (T2D)
    const diabeticProfile: ClinicalProfile = {
      ...baseProfile,
      userId: 'diabetic_user',
      conditions: ['t2d'],
    };

    // Profile B: Hypertensive (HTN)
    const hypertensiveProfile: ClinicalProfile = {
      ...baseProfile,
      userId: 'htn_user',
      conditions: ['htn'],
    };

    // Profile C: Healthy / uncalibrated profile
    const healthyProfile: ClinicalProfile = {
      ...baseProfile,
      userId: 'healthy_user',
      conditions: [],
    };

    const resDiabetic = assess(snackIngredients, diabeticProfile);
    const resHypertensive = assess(snackIngredients, hypertensiveProfile);
    const resHealthy = assess(snackIngredients, healthyProfile);

    // Healthy profile should find the ingredients safe
    expect(resHealthy.score).toBe(100);
    expect(resHealthy.verdict).toBe('Recommended');

    // Diabetic profile triggers Sugar and HFCS risks
    const sugarAssessment = resDiabetic.perIngredient.find((p) => p.canonical === 'Sugar');
    expect(sugarAssessment?.riskLevel).toBe('high');
    expect(sugarAssessment?.source).toBeTruthy();
    expect(resDiabetic.score).toBeLessThan(100);

    // Hypertensive profile triggers Salt risk
    const saltAssessment = resHypertensive.perIngredient.find((p) => p.canonical === 'Salt');
    expect(saltAssessment?.riskLevel).toBe('high');
    expect(saltAssessment?.source).toContain('AHA/ACC');

    // Scores between diabetic and hypertensive should evaluate differently based on their active clinical rules
    expect(resDiabetic.score).not.toEqual(resHealthy.score);
    expect(resHypertensive.score).not.toEqual(resHealthy.score);
  });

  it('detects allergen flags and escalates severity for registered user allergies', () => {
    const ingredients = ['Wheat Flour', 'Peanuts', 'Milk Solids'];

    const peanutAllergicProfile: ClinicalProfile = {
      ...baseProfile,
      userId: 'allergy_user',
      allergies: ['peanuts'],
    };

    const nonAllergicProfile: ClinicalProfile = {
      ...baseProfile,
      userId: 'non_allergy_user',
      allergies: [],
    };

    const resAllergic = assess(ingredients, peanutAllergicProfile);
    const resNonAllergic = assess(ingredients, nonAllergicProfile);

    expect(resAllergic.allergenFlags.length).toBeGreaterThan(0);
    expect(resAllergic.allergenFlags[0].allergenId).toBe('peanuts');
    expect(resAllergic.allergenFlags[0].source).toBeTruthy();
    expect(resAllergic.verdict).toBe('Not recommended');

    expect(resNonAllergic.allergenFlags.length).toBe(0);
    expect(resNonAllergic.verdict).toBe('Recommended');
  });

  it('derives nutrition guardrails when threshold in conditionRules.json is exceeded', () => {
    const ingredients = ['Wheat Flour', 'Salt'];

    const highSodiumNutrition: NutritionTable = {
      energy: null,
      fat: null,
      sugar: null,
      sodium: {
        label: 'Sodium',
        value: 800, // exceeds 350mg servingThresholdMax
        unit: 'mg',
        per: 'serving',
      },
      protein: null,
    };

    const htnProfile: ClinicalProfile = {
      ...baseProfile,
      conditions: ['htn'],
    };

    const result = assess(
      {
        ingredients,
        nutrition: highSodiumNutrition,
      },
      htnProfile
    );

    expect(result.guardrails.length).toBe(1);
    expect(result.guardrails[0].nutrient).toBe('sodium');
    expect(result.guardrails[0].foundValue).toBe(800);
    expect(result.guardrails[0].source).toBeTruthy();
  });

  it('omits guardrails when nutrition values cannot be derived or are within safe limits', () => {
    const ingredients = ['Wheat Flour'];

    const safeNutrition: NutritionTable = {
      energy: null,
      fat: null,
      sugar: null,
      sodium: {
        label: 'Sodium',
        value: 120, // well under threshold
        unit: 'mg',
        per: 'serving',
      },
      protein: null,
    };

    const result = assess(
      {
        ingredients,
        nutrition: safeNutrition,
      },
      baseProfile
    );

    expect(result.guardrails.length).toBe(0);
  });

  it('reduces analytical confidence when OCR confidence is low or ingredients are unknown', () => {
    const cleanIngredients = ['Sugar', 'Salt'];
    const noisyIngredients: IngredientItem[] = [
      { name: 'Unknown Chemical 99', confidence: 30, children: [], bbox: null },
      { name: 'Gibberish text 123', confidence: 40, children: [], bbox: null },
    ];

    const resClean = assess(cleanIngredients, baseProfile);
    const resNoisy = assess(noisyIngredients, baseProfile);

    expect(resNoisy.confidence).toBeLessThan(resClean.confidence);
  });
});
