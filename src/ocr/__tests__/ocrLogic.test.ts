import { countScriptCharacters, pickDominantScript } from '../ocrEngine';
import {
  UnreadableImageError,
  WorkerFailureError,
  LanguageDataNotFoundError,
} from '../errors';

function runAssertions() {
  console.log('--- Testing Unicode Script Counting & Language Detection ---');

  // Test 1: Pure Latin
  const latinText = 'Ingredients: Whole Wheat Flour, Sunflower Oil, Salt 1.2%';
  const latinCounts = countScriptCharacters(latinText);
  if (pickDominantScript(latinCounts) !== 'eng') {
    throw new Error(`Failed Latin test. Expected 'eng', got ${pickDominantScript(latinCounts)}`);
  }

  // Test 2: Bilingual Hindi & English
  const hindiEngText = 'Ingredients: मोठ दाल का आटा (Moth Bean Flour 43%), बेसन (Gram Flour 12%)';
  const hindiEngCounts = countScriptCharacters(hindiEngText);
  if (pickDominantScript(hindiEngCounts) !== 'eng+hin') {
    throw new Error(`Failed Hindi+Eng test. Expected 'eng+hin', got ${pickDominantScript(hindiEngCounts)}`);
  }

  // Test 3: Bilingual Arabic & English
  const araEngText = 'Ingredients: زبدة الفول السوداني (Peanut Butter 95%), Salt 1%';
  const araEngCounts = countScriptCharacters(araEngText);
  if (pickDominantScript(araEngCounts) !== 'eng+ara') {
    throw new Error(`Failed Ara+Eng test. Expected 'eng+ara', got ${pickDominantScript(araEngCounts)}`);
  }

  // Test 4: Pure Devanagari
  const pureHindiText = 'सामग्री: गेहूं का आटा, नमक, चीनी';
  const pureHindiCounts = countScriptCharacters(pureHindiText);
  if (pickDominantScript(pureHindiCounts) !== 'hin') {
    throw new Error(`Failed Pure Hindi test. Expected 'hin', got ${pickDominantScript(pureHindiCounts)}`);
  }

  // Test 5: Pure Arabic
  const pureAraText = 'المكونات: دقيق القمح الكامل، زيت عباد الشمس، ملح';
  const pureAraCounts = countScriptCharacters(pureAraText);
  if (pickDominantScript(pureAraCounts) !== 'ara') {
    throw new Error(`Failed Pure Arabic test. Expected 'ara', got ${pickDominantScript(pureAraCounts)}`);
  }

  // Test 6: Typed Errors Check
  console.log('--- Testing Typed Errors ---');
  const imgErr = new UnreadableImageError('Cannot decode image');
  if (imgErr.code !== 'UNREADABLE_IMAGE' || !(imgErr instanceof UnreadableImageError)) {
    throw new Error('UnreadableImageError failed assertions');
  }

  const workerErr = new WorkerFailureError('Worker crashed');
  if (workerErr.code !== 'WORKER_FAILURE' || !(workerErr instanceof WorkerFailureError)) {
    throw new Error('WorkerFailureError failed assertions');
  }

  const langErr = new LanguageDataNotFoundError('hin', 'Missing data');
  if (
    langErr.code !== 'LANGUAGE_DATA_NOT_FOUND' ||
    langErr.language !== 'hin' ||
    !(langErr instanceof LanguageDataNotFoundError)
  ) {
    throw new Error('LanguageDataNotFoundError failed assertions');
  }

  console.log('✓ All OCR assertions passed successfully!');
}

runAssertions();

