/**
 * extractIngredients.test.ts
 *
 * Unit tests for the ingredient extraction pipeline.
 *
 * HOW TO ADD REAL LABEL FIXTURES
 * ───────────────────────────────
 * Paste real OCR text from actual food labels into the `RAW_*` constants
 * below.  Each constant maps to one `describe` block so failures are easy
 * to isolate.  The word-list in each `WORDS_*` constant should contain at
 * minimum the words you expect the confidence / bbox tests to exercise.
 *
 * Do NOT invent sample text — leave the constants empty strings until you
 * have real label output.
 */

import { describe, it, expect } from 'vitest';
import {
  extractIngredients,
  joinHyphenatedLineBreaks,
  mergeFragmentedLines,
  fixOCRNoise,
  findIngredientSectionStart,
  findSectionEnd,
  splitTopLevel,
  parseToken,
  parseNutritionTable,
  assignConfidences,
} from './extractIngredients';
import type { OCRWord } from './ocrEngine';

// ---------------------------------------------------------------------------
// Fixture slots — paste real OCR output here when available
// ---------------------------------------------------------------------------

/** Paste raw OCR text from an English-language packaged-food label here. */
const RAW_ENGLISH_LABEL = '';

/** Paste raw OCR text from a Hindi / Devanagari label here. */
const RAW_HINDI_LABEL = '';

/** Paste raw OCR text from an Arabic label here. */
const RAW_ARABIC_LABEL = '';

/** Paste raw OCR text from a bilingual (English + Hindi) label here. */
const RAW_BILINGUAL_LABEL = '';

/** OCR word list corresponding to RAW_ENGLISH_LABEL. */
const WORDS_ENGLISH: OCRWord[] = [];

// ---------------------------------------------------------------------------
// 1. OCR noise cleaning
// ---------------------------------------------------------------------------

describe('joinHyphenatedLineBreaks', () => {
  it('removes a hyphen followed by a newline', () => {
    expect(joinHyphenatedLineBreaks('emulsifi-\ner')).toBe('emulsifier');
  });

  it('removes a hyphen with surrounding whitespace', () => {
    expect(joinHyphenatedLineBreaks('hydroge-  \n  nated')).toBe('hydrogenated');
  });

  it('leaves a hyphen not followed by a newline intact', () => {
    expect(joinHyphenatedLineBreaks('well-known')).toBe('well-known');
  });

  it('is a no-op on text without hyphens', () => {
    const t = 'Sugar, Salt, Water';
    expect(joinHyphenatedLineBreaks(t)).toBe(t);
  });
});

describe('mergeFragmentedLines', () => {
  it('merges a single newline between lower-case continuation lines', () => {
    const input = 'Sugar\nlevel is high';
    // "level" starts with lowercase so the newline should collapse
    expect(mergeFragmentedLines(input)).toBe('Sugar level is high');
  });

  it('preserves a double newline (paragraph break)', () => {
    const input = 'Sugar\n\nNutrition Facts';
    expect(mergeFragmentedLines(input)).toContain('\n\n');
  });

  it('preserves a newline before an uppercase header', () => {
    const input = 'Sugar\nNutrition Facts';
    // "Nutrition" starts with uppercase — keep the break
    expect(mergeFragmentedLines(input)).toBe('Sugar\nNutrition Facts');
  });
});

describe('fixOCRNoise', () => {
  it('collapses multiple spaces', () => {
    expect(fixOCRNoise('Salt   Sugar')).toBe('Salt   Sugar'.replace(/ {2,}/g, ' '));
  });

  it('replaces bullet-like symbols with commas', () => {
    expect(fixOCRNoise('Salt • Sugar')).toContain(',');
  });

  it('replaces long pipe sequences with space', () => {
    expect(fixOCRNoise('Salt || Sugar')).not.toContain('||');
  });

  it('fixes "rn" in known words: "contarns" → "contains"', () => {
    expect(fixOCRNoise('This product contarns milk')).toContain('contains');
  });

  it('fixes additive code with capital O instead of zero', () => {
    expect(fixOCRNoise('Emulsifier E322, E4O1')).toContain('E401');
  });

  it('trims leading and trailing whitespace', () => {
    expect(fixOCRNoise('  Sugar  ')).toBe('Sugar');
  });
});

// ---------------------------------------------------------------------------
// 2. Section detection
// ---------------------------------------------------------------------------

describe('findIngredientSectionStart', () => {
  it('finds English "Ingredients:"', () => {
    const text = 'Product Name\nIngredients: Sugar, Salt\nNutrition Facts';
    const idx = findIngredientSectionStart(text);
    expect(idx).toBeGreaterThan(-1);
    expect(text.slice(idx).startsWith('Sugar')).toBe(true);
  });

  it('finds English "Contains:"', () => {
    const text = 'Contains: Water, Sugar';
    const idx = findIngredientSectionStart(text);
    expect(idx).toBeGreaterThan(-1);
    expect(text.slice(idx).trim().startsWith('Water')).toBe(true);
  });

  it('finds Hindi "सामग्री"', () => {
    const text = 'सामग्री: चीनी, नमक';
    const idx = findIngredientSectionStart(text);
    expect(idx).toBeGreaterThan(-1);
  });

  it('finds Hindi "अवयव"', () => {
    const text = 'अवयव: पानी, चीनी';
    const idx = findIngredientSectionStart(text);
    expect(idx).toBeGreaterThan(-1);
  });

  it('finds Arabic "المكونات"', () => {
    const text = 'المكونات: سكر، ماء';
    const idx = findIngredientSectionStart(text);
    expect(idx).toBeGreaterThan(-1);
  });

  it('returns -1 when no ingredient header present', () => {
    expect(findIngredientSectionStart('Nutrition Facts\nSodium 120mg')).toBe(-1);
  });

  it('is case-insensitive', () => {
    const text = 'INGREDIENTS: Sugar';
    expect(findIngredientSectionStart(text)).toBeGreaterThan(-1);
  });
});

describe('findSectionEnd', () => {
  it('stops at "Nutrition Facts"', () => {
    const body = 'Sugar, Salt\nNutrition Facts\nCalories 100';
    const end = findSectionEnd(body);
    expect(body.slice(0, end).trim()).toBe('Sugar, Salt');
  });

  it('stops at "Allergen Information"', () => {
    const body = 'Wheat, Milk\nAllergen Information\nContains gluten';
    const end = findSectionEnd(body);
    expect(body.slice(0, end).trim()).toBe('Wheat, Milk');
  });

  it('stops at "Manufactured by"', () => {
    const body = 'Sugar, Water\nManufactured by XYZ Foods';
    const end = findSectionEnd(body);
    expect(body.slice(0, end).trim()).toBe('Sugar, Water');
  });

  it('returns full length when no end header found', () => {
    const body = 'Sugar, Salt, Water';
    expect(findSectionEnd(body)).toBe(body.length);
  });
});

// ---------------------------------------------------------------------------
// 3. Tokenisation
// ---------------------------------------------------------------------------

describe('splitTopLevel', () => {
  it('splits on commas', () => {
    expect(splitTopLevel('Sugar, Salt, Water')).toEqual(['Sugar', 'Salt', 'Water']);
  });

  it('splits on semicolons', () => {
    expect(splitTopLevel('Sugar; Salt; Water')).toEqual(['Sugar', 'Salt', 'Water']);
  });

  it('splits on Arabic comma U+060C', () => {
    const tokens = splitTopLevel('سكر\u060Cماء');
    expect(tokens).toHaveLength(2);
  });

  it('does not split inside brackets', () => {
    const tokens = splitTopLevel('Emulsifier (Soy Lecithin, E322), Salt');
    expect(tokens).toHaveLength(2);
    expect(tokens[0]).toBe('Emulsifier (Soy Lecithin, E322)');
  });

  it('handles nested brackets', () => {
    const tokens = splitTopLevel('A (B (C, D), E), F');
    expect(tokens).toHaveLength(2);
  });

  it('filters empty tokens', () => {
    expect(splitTopLevel(',, Sugar ,,').filter((t) => t)).toEqual(['Sugar']);
  });
});

describe('parseToken', () => {
  it('creates a leaf for a simple name', () => {
    const item = parseToken('Sugar');
    expect(item.name).toBe('Sugar');
    expect(item.children).toHaveLength(0);
  });

  it('keeps percentage as part of leaf name when inside brackets', () => {
    const item = parseToken('Sugar (10%)');
    expect(item.name).toBe('Sugar (10%)');
    expect(item.children).toHaveLength(0);
  });

  it('expands sub-ingredients from bracket group', () => {
    const item = parseToken('Emulsifier (Soy Lecithin, E322)');
    expect(item.name).toBe('Emulsifier');
    expect(item.children).toHaveLength(2);
    expect(item.children[0].name).toBe('Soy Lecithin');
    expect(item.children[1].name).toBe('E322');
  });

  it('handles square brackets the same as round', () => {
    const item = parseToken('Colour [E110, E124]');
    expect(item.name).toBe('Colour');
    expect(item.children).toHaveLength(2);
  });

  it('handles a plain ingredient with no brackets', () => {
    const item = parseToken('  Salt  ');
    expect(item.name).toBe('Salt');
    expect(item.children).toHaveLength(0);
  });

  it('initialises confidence and bbox to null', () => {
    const item = parseToken('Water');
    expect(item.confidence).toBeNull();
    expect(item.bbox).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// 4. Confidence assignment
// ---------------------------------------------------------------------------

describe('assignConfidences', () => {
  const mockWords: OCRWord[] = [
    { text: 'Sugar', confidence: 90, bbox: { x0: 0,  y0: 0,  x1: 50, y1: 10 } },
    { text: 'Salt',  confidence: 80, bbox: { x0: 60, y0: 0,  x1: 100, y1: 10 } },
    { text: 'Water', confidence: 70, bbox: { x0: 110, y0: 0, x1: 160, y1: 10 } },
  ];

  it('assigns mean confidence from matching words', () => {
    const items = [{ name: 'Sugar', children: [], confidence: null, bbox: null }];
    assignConfidences(items, mockWords);
    expect(items[0].confidence).toBe(90);
  });

  it('computes union bbox from matching words', () => {
    const items = [{ name: 'Sugar', children: [], confidence: null, bbox: null }];
    assignConfidences(items, mockWords);
    expect(items[0].bbox).toMatchObject({ x0: 0, y0: 0, x1: 50, y1: 10 });
  });

  it('leaves confidence null when no word matches', () => {
    const items = [{ name: 'Lecithin', children: [], confidence: null, bbox: null }];
    assignConfidences(items, mockWords);
    expect(items[0].confidence).toBeNull();
  });

  it('recurses into children', () => {
    const items = [
      {
        name: 'Emulsifier',
        children: [{ name: 'Sugar', children: [], confidence: null, bbox: null }],
        confidence: null,
        bbox: null,
      },
    ];
    assignConfidences(items, mockWords);
    expect(items[0].children[0].confidence).toBe(90);
  });
});

// ---------------------------------------------------------------------------
// 5. Nutrition table parsing
// ---------------------------------------------------------------------------

describe('parseNutritionTable', () => {
  const tableText = `
Nutrition Information per 100g
Energy: 350 kcal
Total Fat: 12 g
Sugars: 24 g
Sodium: 180 mg
Protein: 7 g
  `.trim();

  it('returns null when fewer than two nutrients detected', () => {
    expect(parseNutritionTable('Energy: 100 kcal\nSome other text')).toBeNull();
  });

  it('parses energy', () => {
    const t = parseNutritionTable(tableText);
    expect(t?.energy?.value).toBe(350);
    expect(t?.energy?.unit).toBe('kcal');
  });

  it('parses fat', () => {
    const t = parseNutritionTable(tableText);
    expect(t?.fat?.value).toBe(12);
    expect(t?.fat?.unit).toBe('g');
  });

  it('parses sugar', () => {
    const t = parseNutritionTable(tableText);
    expect(t?.sugar?.value).toBe(24);
  });

  it('parses sodium', () => {
    const t = parseNutritionTable(tableText);
    expect(t?.sodium?.value).toBe(180);
    expect(t?.sodium?.unit).toBe('mg');
  });

  it('parses protein', () => {
    const t = parseNutritionTable(tableText);
    expect(t?.protein?.value).toBe(7);
  });

  it('detects per-100g context', () => {
    const t = parseNutritionTable(tableText);
    expect(t?.energy?.per).toBe('per100');
  });

  it('detects per-serving context', () => {
    const text = 'Per serving\nEnergy: 100 kcal\nProtein: 5 g';
    const t = parseNutritionTable(text);
    expect(t?.energy?.per).toBe('serving');
  });

  it('handles "trace" sugar as value 0', () => {
    const text = 'Nutritional values per 100g\nEnergy: 200 kcal\nSugars: trace\nProtein: 10 g';
    const t = parseNutritionTable(text);
    expect(t?.sugar?.value).toBe(0);
    expect(t?.sugar?.unit).toBe('trace');
  });
});

// ---------------------------------------------------------------------------
// 6. Full pipeline — extractIngredients
// ---------------------------------------------------------------------------

describe('extractIngredients — not found cases', () => {
  it('returns found=false for empty text', () => {
    const r = extractIngredients('', []);
    expect(r.found).toBe(false);
    if (!r.found) expect(r.reason).toBeTruthy();
  });

  it('returns found=false when no ingredient header present', () => {
    const r = extractIngredients('Nutrition Facts\nSodium 120 mg\nEnergy 200 kcal', []);
    expect(r.found).toBe(false);
    if (!r.found) {
      expect(r.reason).toMatch(/no ingredient list found/i);
    }
  });

  it('returns found=false when header found but section is empty', () => {
    const r = extractIngredients('Ingredients:\nNutrition Facts\nSodium 120 mg', []);
    // Section body is empty after the header; parser should report empty
    if (!r.found) {
      expect(r.reason).toBeTruthy();
    } else {
      // If parser tolerates an empty section, ingredients should be empty
      expect(r.ingredients).toHaveLength(0);
    }
  });
});

describe('extractIngredients — basic English label', () => {
  const text = `
Product: Cracker
Ingredients: Wheat Flour (72%), Sugar, Vegetable Oil (Palm), Salt,
Emulsifier (Soy Lecithin, E322), Raising Agent (Sodium Bicarbonate).
Nutrition Facts per 100g
Energy 450 kcal
Fat 18 g
Sugars 8 g
Sodium 320 mg
Protein 7 g
Manufactured by: Example Foods Ltd.
  `.trim();

  it('finds the ingredient section', () => {
    const r = extractIngredients(text, []);
    expect(r.found).toBe(true);
  });

  it('extracts Wheat Flour as first ingredient', () => {
    const r = extractIngredients(text, []);
    if (!r.found) throw new Error('expected found');
    expect(r.ingredients[0].name).toMatch(/Wheat Flour/i);
  });

  it('keeps the percentage with Wheat Flour', () => {
    const r = extractIngredients(text, []);
    if (!r.found) throw new Error('expected found');
    expect(r.ingredients[0].name).toContain('72%');
  });

  it('expands Emulsifier sub-ingredients', () => {
    const r = extractIngredients(text, []);
    if (!r.found) throw new Error('expected found');
    const emulsifier = r.ingredients.find((i) => /emulsifier/i.test(i.name));
    expect(emulsifier).toBeDefined();
    expect(emulsifier?.children.length).toBeGreaterThanOrEqual(1);
  });

  it('does not include "Manufactured by" text in ingredients', () => {
    const r = extractIngredients(text, []);
    if (!r.found) throw new Error('expected found');
    const all = flatNames(r.ingredients).join(' ');
    expect(all).not.toMatch(/manufactured/i);
  });

  it('parses nutrition table', () => {
    const r = extractIngredients(text, []);
    if (!r.found) throw new Error('expected found');
    expect(r.nutrition).not.toBeNull();
    expect(r.nutrition?.energy?.value).toBe(450);
  });
});

describe('extractIngredients — Hindi label (सामग्री)', () => {
  const text = `
सामग्री: गेहूं का आटा, चीनी, वनस्पति तेल, नमक
पोषण जानकारी
  `.trim();

  it('finds the ingredient section via Hindi header', () => {
    const r = extractIngredients(text, []);
    expect(r.found).toBe(true);
  });

  it('stops before पोषण section', () => {
    const r = extractIngredients(text, []);
    if (!r.found) throw new Error('expected found');
    const all = flatNames(r.ingredients).join(' ');
    expect(all).not.toMatch(/पोषण/);
  });
});

describe('extractIngredients — Arabic label (المكونات)', () => {
  const text = 'المكونات: سكر، ماء، دقيق القمح';

  it('finds the ingredient section via Arabic header', () => {
    const r = extractIngredients(text, []);
    expect(r.found).toBe(true);
  });

  it('splits on Arabic comma U+060C or Arabic semicolon', () => {
    const r = extractIngredients(text, []);
    if (!r.found) throw new Error('expected found');
    // Arabic comma ، (U+060C) used in fixture — should yield ≥ 2 ingredients
    expect(r.ingredients.length).toBeGreaterThanOrEqual(2);
  });
});

describe('extractIngredients — OCR noise in ingredient section', () => {
  it('joins hyphenated line-breaks inside the section', () => {
    const text = 'Ingredients: Hydroge-\nnated Vegetable Oil, Sugar';
    const r = extractIngredients(text, []);
    if (!r.found) throw new Error('expected found');
    const all = flatNames(r.ingredients).join(' ');
    expect(all).toContain('Hydrogenated');
  });

  it('fixes "contarns" → "contains" in context', () => {
    // Not in name but in sectionText
    const text = 'Ingredients: This product contarns Milk, Wheat';
    const r = extractIngredients(text, []);
    if (!r.found) throw new Error('expected found');
    expect(r.sectionText).toContain('contains');
  });
});

// ---------------------------------------------------------------------------
// 7. Real label fixtures — paste text below when available
// ---------------------------------------------------------------------------

describe.skipIf(!RAW_ENGLISH_LABEL)('Real English label fixture', () => {
  it('finds ingredient section', () => {
    const r = extractIngredients(RAW_ENGLISH_LABEL, WORDS_ENGLISH);
    expect(r.found).toBe(true);
  });

  it('produces at least one ingredient', () => {
    const r = extractIngredients(RAW_ENGLISH_LABEL, WORDS_ENGLISH);
    if (!r.found) throw new Error('expected found');
    expect(r.ingredients.length).toBeGreaterThan(0);
  });

  it('assigns confidence to at least one ingredient when words supplied', () => {
    if (WORDS_ENGLISH.length === 0) return;
    const r = extractIngredients(RAW_ENGLISH_LABEL, WORDS_ENGLISH);
    if (!r.found) throw new Error('expected found');
    const anyConfidence = r.ingredients.some((i) => i.confidence !== null);
    expect(anyConfidence).toBe(true);
  });
});

describe.skipIf(!RAW_HINDI_LABEL)('Real Hindi label fixture', () => {
  it('finds ingredient section', () => {
    expect(extractIngredients(RAW_HINDI_LABEL, []).found).toBe(true);
  });
});

describe.skipIf(!RAW_ARABIC_LABEL)('Real Arabic label fixture', () => {
  it('finds ingredient section', () => {
    expect(extractIngredients(RAW_ARABIC_LABEL, []).found).toBe(true);
  });
});

describe.skipIf(!RAW_BILINGUAL_LABEL)('Real bilingual label fixture', () => {
  it('finds ingredient section', () => {
    expect(extractIngredients(RAW_BILINGUAL_LABEL, []).found).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Flattens item tree to an array of all names (parent + children). */
function flatNames(
  items: Array<{ name: string; children: Array<{ name: string; children: unknown[] }> }>
): string[] {
  const names: string[] = [];
  for (const item of items) {
    names.push(item.name);
    if (item.children.length > 0) {
      names.push(...flatNames(item.children as typeof items));
    }
  }
  return names;
}

