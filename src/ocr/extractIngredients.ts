/**
 * extractIngredients.ts
 *
 * Turns raw OCR output into a structured ingredient list and an optional
 * nutrition table, entirely in pure TypeScript with no DOM dependency.
 *
 * Pipeline:
 *  1. Find the ingredient section by header keywords (EN / HI / AR).
 *  2. Clip the section at the next recognised header.
 *  3. Clean OCR noise (hyphen line-breaks, 0↔O, 1↔l, rn→m, stray symbols).
 *  4. Split into tokens on commas / semicolons / Arabic-script separators.
 *  5. Expand bracket groups into parent + children.
 *  6. Assign per-ingredient confidence from the OCR word list.
 *  7. Parse a nutrition table if one is detectable.
 */

import type { OCRWord, OCRBoundingBox } from './ocrEngine';

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export interface IngredientItem {
  /** Cleaned ingredient name, possibly including a percentage. */
  name: string;
  /**
   * Child ingredients expanded from bracket notation, e.g.
   *   "Emulsifier (Soy Lecithin, E322)" → children = ["Soy Lecithin", "E322"]
   */
  children: IngredientItem[];
  /**
   * Mean confidence of the OCR words whose text overlaps this ingredient name.
   * Null when no matching words were found.
   */
  confidence: number | null;
  /**
   * Union bounding box of all OCR words that contributed to this ingredient.
   * Null when no matching words were found.
   */
  bbox: OCRBoundingBox | null;
  /** Standardized canonical name mapped from reference dictionary */
  canonicalName?: string;
  /** Detected INS / E additive code (e.g. "INS 621", "E322") */
  additiveCode?: string | null;
  /** Whether recognition or mapping is uncertain */
  isUncertain?: boolean;
}

export interface NutritionEntry {
  /** Nutrient label as found on the label. */
  label: string;
  /** Numeric value (may include decimals). */
  value: number;
  /** Unit as found on the label (g, mg, kcal, kJ …). */
  unit: string;
  /**
   * Per-serving or per-100g/ml context, inferred from the table header.
   * Null if the table does not state it.
   */
  per: 'serving' | 'per100' | null;
}

export interface NutritionTable {
  energy:  NutritionEntry | null;
  fat:     NutritionEntry | null;
  sugar:   NutritionEntry | null;
  sodium:  NutritionEntry | null;
  protein: NutritionEntry | null;
}

/** Returned when the ingredient section header is not found in the OCR text. */
export interface IngredientNotFound {
  found: false;
  reason: string;
}

/** Returned when the ingredient section is found and parsed successfully. */
export interface IngredientFound {
  found: true;
  /** Raw text of the ingredient section, after noise-cleaning. */
  sectionText: string;
  ingredients: IngredientItem[];
  /** Null when no nutrition table block is detected nearby. */
  nutrition: NutritionTable | null;
}

export type ExtractResult = IngredientFound | IngredientNotFound;

// ---------------------------------------------------------------------------
// Header keyword sets
// ---------------------------------------------------------------------------

/** Ingredient section openers — matched case-insensitively. */
const INGREDIENT_HEADERS = [
  // English
  'ingredients',
  'ingredient',
  'contains',
  // Hindi (Devanagari)
  'सामग्री',
  'अवयव',
  // Arabic
  'المكونات',
  'مكونات',
];

/**
 * Headers that mark the END of the ingredient section.
 * Listed roughly in order of occurrence on a typical FMCG label.
 */
const SECTION_END_HEADERS = [
  // English
  'nutrition facts',
  'nutrition information',
  'nutritional information',
  'nutritional value',
  'nutritional values',
  'allergen',
  'allergens',
  'allergy advice',
  'may contain',
  'storage',
  'store in',
  'best before',
  'use by',
  'manufactured by',
  'manufactured in',
  'packed by',
  'packed in',
  'imported by',
  'distributed by',
  'marketed by',
  'net weight',
  'net wt',
  'directions',
  'directions for use',
  'how to use',
  'serving suggestion',
  'serving size',
  'servings per',
  'country of origin',
  'fssai',
  'lic. no',
  'license no',
  'batch no',
  'mfg date',
  'exp date',
  'barcode',
  // Hindi
  'पोषण',
  'भंडारण',
  'निर्माता',
  // Arabic
  'القيمة الغذائية',
  'التخزين',
  'المصنّع',
];

// ---------------------------------------------------------------------------
// OCR noise cleaning
// ---------------------------------------------------------------------------

/**
 * Joins hyphenated line-breaks produced when OCR reads a word split across
 * two physical label lines.
 *   "emulsifi-\ner" → "emulsifier"
 */
function joinHyphenatedLineBreaks(text: string): string {
  return text.replace(/-\s*\n\s*/g, '');
}

/**
 * Merges broken lines within what appears to be a single sentence or list.
 * Keeps paragraph breaks (two+ newlines) but collapses single newlines that
 * are not followed by a capitalised header keyword.
 */
function mergeFragmentedLines(text: string): string {
  // Collapse single newlines between lines that do NOT start with a header
  return text.replace(/([^\n])\n(?!\n)(?![A-ZÀÁÉÍÓÚ\u0900-\u097F\u0600-\u06FF])/g, '$1 ');
}

/** Canonical OCR misread corrections applied to the section text. */
const OCR_CORRECTIONS: Array<[RegExp, string | ((...args: string[]) => string)]> = [
  // "rn" → "m" in common ingredient words
  [/\bcomrnon\b/gi,   'common'],
  [/\barnount\b/gi,   'amount'],
  [/\bcontarns\b/gi,  'contains'],
  // Zero / capital-O swap in additive codes like "E3O1" → "E301"
  [/\bE(\d*)O(\d+)\b/g, (_, pre: string, post: string) => `E${pre}0${post}`],
  // Digit-one / lowercase-L swap in codes like "E1ec" → unclear; leave be
  // Strip stray bullets, pipes, underscores used as OCR line-art
  [/[|_]{2,}/g, ' '],
  [/[•·▪◦‣⁃]/g, ','],
  // Multiple spaces → single space
  [/ {2,}/g, ' '],
];

function fixOCRNoise(text: string): string {
  let out = joinHyphenatedLineBreaks(text);
  out = mergeFragmentedLines(out);
  for (const [pattern, replacement] of OCR_CORRECTIONS) {
    // replacement may be a string template or a function
    out = out.replace(pattern, replacement as string);
  }
  return out.trim();
}

// ---------------------------------------------------------------------------
// Section extraction
// ---------------------------------------------------------------------------

/**
 * Finds the ingredient section header in `text` (case-insensitive) and
 * returns the character offset of the first character *after* the header
 * line, or -1 if not found.
 */
function findIngredientSectionStart(text: string): number {
  const lower = text.toLowerCase();
  for (const header of INGREDIENT_HEADERS) {
    const idx = lower.indexOf(header.toLowerCase());
    if (idx === -1) continue;
    // Advance past the header keyword and any trailing colon / whitespace
    let after = idx + header.length;
    while (after < text.length && /[:\s]/.test(text[after])) after++;
    return after;
  }
  return -1;
}

/**
 * Given text starting at the ingredient section body, returns the index of
 * the character where the next recognised section header begins, or the full
 * length if none is found.
 */
function findSectionEnd(sectionBody: string): number {
  const lower = sectionBody.toLowerCase();
  let earliest = sectionBody.length;

  for (const endHeader of SECTION_END_HEADERS) {
    const idx = lower.indexOf(endHeader.toLowerCase());
    if (idx !== -1 && idx < earliest) {
      // Only treat as a section boundary if it appears at the start of a line
      // or after a full-stop / newline (reduces false positives inside text).
      const preceding = idx > 0 ? sectionBody[idx - 1] : '\n';
      if (/[\n\r.;,]/.test(preceding) || idx === 0) {
        earliest = idx;
      }
    }
  }

  return earliest;
}

// ---------------------------------------------------------------------------
// Ingredient tokenisation
// ---------------------------------------------------------------------------

/**
 * Arabic / Hindi separators in addition to ASCII punctuation.
 *
 * U+060C  ARABIC COMMA
 * U+061B  ARABIC SEMICOLON
 * U+0964  DEVANAGARI DANDA (sentence-end, used as separator on some labels)
 */
const SEPARATOR_REGEX = /[,;\u060C\u061B\u0964]+/;

/**
 * Splits a flat ingredient text into raw tokens, preserving bracket groups
 * so that sub-ingredients are not split out yet.
 *
 * Strategy: scan character-by-character, tracking bracket depth.
 * Split on separators only when depth === 0.
 */
function splitTopLevel(text: string): string[] {
  const tokens: string[] = [];
  let depth = 0;
  let current = '';

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '(' || ch === '[') {
      depth++;
      current += ch;
    } else if (ch === ')' || ch === ']') {
      depth = Math.max(0, depth - 1);
      current += ch;
    } else if (depth === 0 && SEPARATOR_REGEX.test(ch)) {
      const t = current.trim();
      if (t) tokens.push(t);
      current = '';
    } else {
      current += ch;
    }
  }

  const tail = current.trim();
  if (tail) tokens.push(tail);

  return tokens;
}

/**
 * Parses a single raw token into an IngredientItem (confidence / bbox filled
 * by a later pass).
 *
 * "Emulsifier (Soy Lecithin, E322)" →
 *   { name: "Emulsifier", children: [{ name: "Soy Lecithin" }, { name: "E322" }] }
 */
function parseToken(raw: string): IngredientItem {
  const bracketMatch = raw.match(/^(.*?)\s*[\(\[](.*?)[\)\]]\s*(%?)\s*$/s);

  if (bracketMatch) {
    const parentPart = bracketMatch[1].trim();
    const innerPart  = bracketMatch[2].trim();
    const trailingPct = bracketMatch[3] ?? '';

    // If the inner part looks like a pure percentage, keep it as part of name
    if (/^\d+(\.\d+)?%?$/.test(innerPart)) {
      return makeLeaf(`${parentPart} (${innerPart}${trailingPct})`);
    }

    // Otherwise treat inner content as comma-separated sub-ingredients
    const children = splitTopLevel(innerPart).map(parseToken);
    return {
      name: parentPart,
      children,
      confidence: null,
      bbox: null,
    };
  }

  return makeLeaf(raw.trim());
}

function makeLeaf(name: string): IngredientItem {
  return { name, children: [], confidence: null, bbox: null };
}

// ---------------------------------------------------------------------------
// Confidence and bbox assignment
// ---------------------------------------------------------------------------

/**
 * Checks whether `word` textually contributes to `ingredientName`.
 * Simple substring match — good enough for assigning confidence scores.
 */
function wordBelongsTo(word: OCRWord, ingredientName: string): boolean {
  const wt = word.text.toLowerCase().trim();
  const name = ingredientName.toLowerCase();
  return wt.length >= 2 && name.includes(wt);
}

function unionBbox(boxes: OCRBoundingBox[]): OCRBoundingBox | null {
  if (boxes.length === 0) return null;
  return {
    x0: Math.min(...boxes.map((b) => b.x0)),
    y0: Math.min(...boxes.map((b) => b.y0)),
    x1: Math.max(...boxes.map((b) => b.x1)),
    y1: Math.max(...boxes.map((b) => b.y1)),
  };
}

function assignConfidences(items: IngredientItem[], words: OCRWord[]): void {
  for (const item of items) {
    const matching = words.filter((w) => wordBelongsTo(w, item.name));
    if (matching.length > 0) {
      item.confidence =
        Math.round(matching.reduce((s, w) => s + w.confidence, 0) / matching.length);
      item.bbox = unionBbox(matching.map((w) => w.bbox));
    }
    if (item.children.length > 0) {
      assignConfidences(item.children, words);
    }
  }
}

// ---------------------------------------------------------------------------
// Nutrition table parsing
// ---------------------------------------------------------------------------

/**
 * Nutrient patterns:  label → canonical key.
 * Each entry is [regex to find the label, canonical key].
 */
const NUTRIENT_PATTERNS: Array<[RegExp, keyof NutritionTable]> = [
  [/energy|calories|kcal|kj|kilojoule/i,                          'energy'],
  [/total\s+fat|fat\s+\(total\)|fat(?!\w)/i,                      'fat'],
  [/total\s+sugar|sugars?(?!\w)/i,                                 'sugar'],
  [/sodium|salt(?!\w)/i,                                           'sodium'],
  [/protein(?!\w)/i,                                               'protein'],
];

/** Matches "123", "1.23", "< 0.5", "trace" */
const VALUE_REGEX = /(?:<\s*)?(\d+(?:\.\d+)?)|trace/i;

/** Matches units: g, mg, kcal, kJ */
const UNIT_REGEX = /\b(kcal|kj|mg|g)\b/i;

function parseNutritionValue(raw: string): { value: number; unit: string } | null {
  if (/trace/i.test(raw)) return { value: 0, unit: 'trace' };

  const valMatch = VALUE_REGEX.exec(raw);
  if (!valMatch || valMatch[1] === undefined) return null;

  const unitMatch = UNIT_REGEX.exec(raw);
  return {
    value: parseFloat(valMatch[1]),
    unit: unitMatch ? unitMatch[1].toLowerCase() : '',
  };
}

/**
 * Looks for a nutrition table block in the full OCR text.
 * Returns null if no recognisable block is detected.
 */
function parseNutritionTable(fullText: string): NutritionTable | null {
  // Does the text contain at least two of our target nutrients?
  const matchCount = NUTRIENT_PATTERNS.filter(([re]) => re.test(fullText)).length;
  if (matchCount < 2) return null;

  // Determine per-serving or per-100g context from the table header
  let per: NutritionEntry['per'] = null;
  if (/per\s*100\s*(g|ml)/i.test(fullText)) per = 'per100';
  else if (/per\s*serv(ing)?/i.test(fullText))   per = 'serving';

  const result: NutritionTable = {
    energy: null, fat: null, sugar: null, sodium: null, protein: null,
  };

  // Split into lines for row-based parsing
  const lines = fullText.split(/\r?\n/);

  for (const line of lines) {
    for (const [pattern, key] of NUTRIENT_PATTERNS) {
      if (!pattern.test(line)) continue;
      if (result[key] !== null) continue; // already found

      const parsed = parseNutritionValue(line);
      if (parsed) {
        result[key] = {
          label: line.trim().split(/\s{2,}|\t/)[0]?.trim() ?? line.trim(),
          value: parsed.value,
          unit: parsed.unit,
          per,
        };
      }
    }
  }

  // Return null if we could not parse at least one value
  const anyFound = Object.values(result).some((v) => v !== null);
  return anyFound ? result : null;
}

// ---------------------------------------------------------------------------
// Main exported function
// ---------------------------------------------------------------------------

/**
 * Extracts a cleaned ingredient list and optional nutrition table from OCR output.
 *
 * @param rawText   - `rawText` from an `OCRResult`.
 * @param words     - `words` array from an `OCRResult`, used for per-ingredient
 *                    confidence scoring and bounding-box attribution.
 * @returns `IngredientFound` when the ingredient section is detected,
 *          `IngredientNotFound` with an explicit reason otherwise.
 */
export function extractIngredients(rawText: string, words: OCRWord[]): ExtractResult {
  if (!rawText.trim()) {
    return { found: false, reason: 'OCR produced no text.' };
  }

  // 1. Find ingredient section
  const sectionStart = findIngredientSectionStart(rawText);
  if (sectionStart === -1) {
    return {
      found: false,
      reason:
        'No ingredient list found. Expected a header such as "Ingredients", ' +
        '"Contains", "सामग्री", "अवयव", or "المكونات".',
    };
  }

  const bodyText = rawText.slice(sectionStart);
  const sectionEnd = findSectionEnd(bodyText);
  const rawSection = bodyText.slice(0, sectionEnd);

  // 2. Clean OCR noise
  const cleanedSection = fixOCRNoise(rawSection);

  if (!cleanedSection.trim()) {
    return {
      found: false,
      reason: 'Ingredient section header was found but the section body is empty.',
    };
  }

  // 3. Tokenise and parse
  const tokens = splitTopLevel(cleanedSection);
  const ingredients: IngredientItem[] = tokens
    .map((t) => t.trim())
    .filter((t) => t.length > 0)
    .map(parseToken);

  // 4. Assign OCR confidence and bounding boxes
  assignConfidences(ingredients, words);

  // 5. Parse nutrition table (from the full text so we don't miss it)
  const nutrition = parseNutritionTable(rawText);

  return {
    found: true,
    sectionText: cleanedSection,
    ingredients,
    nutrition,
  };
}

// ---------------------------------------------------------------------------
// Named exports of internal helpers — useful for unit testing each stage
// in isolation without going through the full pipeline.
// ---------------------------------------------------------------------------

export {
  joinHyphenatedLineBreaks,
  mergeFragmentedLines,
  fixOCRNoise,
  findIngredientSectionStart,
  findSectionEnd,
  splitTopLevel,
  parseToken,
  parseNutritionTable,
  assignConfidences,
};
