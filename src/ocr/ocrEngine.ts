import { createWorker, OEM, type Worker as TesseractWorker } from 'tesseract.js';
import {
  LanguageDataNotFoundError,
  UnreadableImageError,
  WorkerFailureError,
  type BaseOCRError,
} from './errors';
import { preprocessImage, type ImageSource, type PreprocessOptions } from './preprocess';

export type SupportedScript = 'eng' | 'hin' | 'ara' | 'eng+hin' | 'eng+ara';

export interface OCRBoundingBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface OCRWord {
  text: string;
  confidence: number;
  bbox: OCRBoundingBox;
}

export interface OCRResult {
  rawText: string;
  words: OCRWord[];
  detectedLanguage: SupportedScript;
  overallConfidence: number;
}

export type OCRProgressCallback = (progress: number, status?: string) => void;

export interface OCROptions {
  /** Target language or 'auto' for dynamic first-pass script detection. Default: 'auto' */
  lang?: SupportedScript | 'auto';
  /** Progress callback reporting percentage (0–100) and status */
  onProgress?: OCRProgressCallback;
  /** Directory URL hosting the plain .traineddata files. Default: origin + '/tessdata' */
  langPath?: string;
  /** Preprocessing options for canvas manipulation */
  preprocess?: boolean | PreprocessOptions;
  /**
   * AbortSignal to cancel in-flight OCR. When aborted, the worker is
   * terminated and the returned promise rejects with an AbortError.
   */
  signal?: AbortSignal;
}

export interface ScriptCounts {
  latin: number;
  devanagari: number;
  arabic: number;
  total: number;
}

// ---------------------------------------------------------------------------
// Singleton worker management
// ---------------------------------------------------------------------------

let activeWorker: TesseractWorker | null = null;
let currentLoadedLanguage: string | null = null;
let currentLangPath: string | null = null;

/** Resolves the default langPath relative to the current origin. */
function resolveDefaultLangPath(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}/tessdata`;
  }
  return '/tessdata';
}

// ---------------------------------------------------------------------------
// Language-data verification (plain .traineddata, no .gz)
// ---------------------------------------------------------------------------

/**
 * Checks that each `lang` part has a reachable plain `.traineddata` file.
 * Uses HEAD, falls back to a range GET if HEAD is blocked.
 */
async function verifyLanguageDataFile(lang: string, langPath: string): Promise<void> {
  const parts = lang.split('+');
  const basePath = langPath.replace(/\/$/, '');

  for (const part of parts) {
    // Plain file — no .gz suffix because gzip:false is set on the worker
    const url = `${basePath}/${part}.traineddata`;
    let accessible = false;

    try {
      const headRes = await fetch(url, { method: 'HEAD' });
      accessible = headRes.ok;
      if (!accessible) {
        throw new LanguageDataNotFoundError(
          part,
          `Language data "${part}.traineddata" not found at ${url} (HTTP ${headRes.status}).`,
          { path: url }
        );
      }
    } catch (err) {
      if (err instanceof LanguageDataNotFoundError) throw err;

      // HEAD blocked by CORS / static server — try a range GET
      try {
        const getRes = await fetch(url, {
          method: 'GET',
          headers: { Range: 'bytes=0-0' },
        });
        accessible = getRes.ok || getRes.status === 206 || getRes.status === 416;
        if (!accessible) {
          throw new LanguageDataNotFoundError(
            part,
            `Language data "${part}.traineddata" not found at ${url} (HTTP ${getRes.status}).`,
            { cause: err, path: url }
          );
        }
      } catch (getErr) {
        if (getErr instanceof LanguageDataNotFoundError) throw getErr;
        throw new LanguageDataNotFoundError(
          part,
          `Cannot access traineddata for language "${part}" at ${url}.`,
          { cause: getErr, path: url }
        );
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Script-character counting and dominant-language detection
// ---------------------------------------------------------------------------

/**
 * Counts characters across the three Unicode ranges used for language detection.
 * - Latin:      A–Z, a–z, U+00C0–U+024F (extended Latin)
 * - Devanagari: U+0900–U+097F
 * - Arabic:     U+0600–U+06FF
 */
export function countScriptCharacters(text: string): ScriptCounts {
  const latin      = (text.match(/[A-Za-z\u00C0-\u024F]/g) ?? []).length;
  const devanagari = (text.match(/[\u0900-\u097F]/g)        ?? []).length;
  const arabic     = (text.match(/[\u0600-\u06FF]/g)        ?? []).length;

  return { latin, devanagari, arabic, total: latin + devanagari + arabic };
}

/**
 * Picks the dominant language for the full OCR pass based on Unicode counts.
 *
 * Rules:
 * - Only Devanagari  → 'hin' (≥ 3 chars) or 'eng+hin' (mixed / too few)
 * - Only Arabic      → 'ara' (≥ 3 chars) or 'eng+ara' (mixed / too few)
 * - Both Devanagari + Latin → 'eng+hin'
 * - Both Arabic + Latin     → 'eng+ara'
 * - Devanagari + Arabic (unusual) → majority wins
 * - Nothing detected → 'eng'
 */
export function pickDominantScript(counts: ScriptCounts): SupportedScript {
  const { latin, devanagari, arabic, total } = counts;

  if (total === 0) return 'eng';

  if (devanagari > 0 && arabic === 0) {
    return latin > 0 || devanagari < 3 ? 'eng+hin' : 'hin';
  }

  if (arabic > 0 && devanagari === 0) {
    return latin > 0 || arabic < 3 ? 'eng+ara' : 'ara';
  }

  if (devanagari > 0 && arabic > 0) {
    return devanagari >= arabic ? 'eng+hin' : 'eng+ara';
  }

  return 'eng';
}

// ---------------------------------------------------------------------------
// Worker lifecycle
// ---------------------------------------------------------------------------

/**
 * Spawns (or reuses) a Tesseract Web Worker configured for offline use:
 * - `gzip: false` → expects plain `.traineddata` files, never `.gz`
 * - `langPath`    → absolute URL to `/tessdata` served by the app
 * - `cacheMethod: 'none'` → skips IndexedDB caching; always reads from disk
 *
 * Workers are reused across calls when `langPath` and `targetLanguage` match.
 */
async function getOrInitWorker(
  targetLanguage: string,
  langPath: string,
  onLoggerProgress?: (p: number, status: string) => void
): Promise<TesseractWorker> {
  await verifyLanguageDataFile(targetLanguage, langPath);

  try {
    if (!activeWorker || currentLangPath !== langPath) {
      // Different langPath or first run — terminate old worker and spawn fresh
      if (activeWorker) {
        await activeWorker.terminate();
        activeWorker = null;
      }

      currentLangPath = langPath;
      currentLoadedLanguage = targetLanguage;

      activeWorker = await createWorker(targetLanguage, OEM.LSTM_ONLY, {
        langPath,
        gzip: false,          // files are plain .traineddata, never compressed
        cacheMethod: 'none',  // no IndexedDB; always fetch from langPath
        logger: (m) => {
          if (onLoggerProgress && typeof m.progress === 'number') {
            onLoggerProgress(m.progress, m.status ?? '');
          }
        },
      });

      return activeWorker;
    }

    // Same worker, different language — reinitialize without spawning a new process
    if (currentLoadedLanguage !== targetLanguage) {
      currentLoadedLanguage = targetLanguage;
      await activeWorker.reinitialize(targetLanguage, OEM.LSTM_ONLY);
    }

    return activeWorker;
  } catch (err) {
    activeWorker = null;
    currentLoadedLanguage = null;

    if ((err as BaseOCRError).code === 'LANGUAGE_DATA_NOT_FOUND') throw err;

    const message = err instanceof Error ? err.message : String(err);
    if (
      message.includes('traineddata') ||
      message.includes('loadLanguage') ||
      message.includes('404') ||
      message.includes('Network error')
    ) {
      throw new LanguageDataNotFoundError(
        targetLanguage,
        `Failed to load language data for "${targetLanguage}": ${message}`,
        { cause: err }
      );
    }

    throw new WorkerFailureError(
      `Tesseract Web Worker failed during initialization: ${message}`,
      { cause: err }
    );
  }
}

// ---------------------------------------------------------------------------
// First-pass canvas (downscaled for speed)
// ---------------------------------------------------------------------------

function createDownscaledPassCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const maxDim = 800;
  let w = source.width;
  let h = source.height;

  if (w > maxDim || h > maxDim) {
    if (w >= h) {
      h = Math.max(1, Math.round((h * maxDim) / w));
      w = maxDim;
    } else {
      w = Math.max(1, Math.round((w * maxDim) / h));
      h = maxDim;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx?.drawImage(source, 0, 0, w, h);
  return canvas;
}

// ---------------------------------------------------------------------------
// Word extraction from Tesseract Page data
// ---------------------------------------------------------------------------

function extractWordsFromPage(pageData: {
  blocks?: Array<{
    paragraphs?: Array<{
      lines?: Array<{
        words?: Array<{
          text?: string;
          confidence?: number;
          bbox?: { x0: number; y0: number; x1: number; y1: number };
        }>;
      }>;
    }>;
  }> | null;
  words?: Array<{
    text?: string;
    confidence?: number;
    bbox?: { x0: number; y0: number; x1: number; y1: number };
  }>;
}): OCRWord[] {
  const words: OCRWord[] = [];

  const pushWord = (
    text: string | undefined,
    confidence: number | undefined,
    bbox: { x0: number; y0: number; x1: number; y1: number } | undefined
  ) => {
    const t = (text ?? '').trim();
    if (t && bbox) {
      words.push({
        text: t,
        confidence: typeof confidence === 'number' ? Math.round(confidence) : 0,
        bbox: { x0: bbox.x0, y0: bbox.y0, x1: bbox.x1, y1: bbox.y1 },
      });
    }
  };

  if (Array.isArray(pageData.blocks)) {
    for (const block of pageData.blocks) {
      for (const para of block.paragraphs ?? []) {
        for (const line of para.lines ?? []) {
          for (const word of line.words ?? []) {
            pushWord(word.text, word.confidence, word.bbox);
          }
        }
      }
    }
  }

  // Fall back to top-level words array if blocks produced nothing
  if (words.length === 0 && Array.isArray(pageData.words)) {
    for (const word of pageData.words) {
      pushWord(word.text, word.confidence, word.bbox);
    }
  }

  return words;
}

// ---------------------------------------------------------------------------
// Abort helper
// ---------------------------------------------------------------------------

/**
 * Checks whether the AbortSignal has been triggered; if so, terminates the
 * active worker (which is the only way to interrupt Tesseract mid-recognition)
 * and throws a DOMException with name 'AbortError'.
 */
function throwIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) {
    // Kill the worker so a stale recognition does not keep running in background
    if (activeWorker) {
      activeWorker.terminate().catch(() => { /* best-effort */ });
      activeWorker = null;
      currentLoadedLanguage = null;
    }
    throw new DOMException('OCR recognition was cancelled.', 'AbortError');
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Runs in-browser OCR entirely in a Tesseract Web Worker (UI thread stays free).
 *
 * Steps:
 * 1. Preprocess the image (downscale → grayscale → contrast boost → optional threshold).
 * 2. If `lang` is 'auto', run a fast first-pass with eng to detect dominant script
 *    (Latin / Devanagari / Arabic) and choose eng, hin, ara, eng+hin or eng+ara.
 * 3. Run the full OCR pass with the selected language(s).
 * 4. Return { rawText, words, detectedLanguage, overallConfidence }.
 *
 * Pass `options.signal` (AbortSignal) to cancel at any point; the promise
 * rejects with a DOMException whose `.name === 'AbortError'`.
 */
export async function recognizeText(
  imageSource: ImageSource,
  options: OCROptions = {}
): Promise<OCRResult> {
  const langPath    = options.langPath ?? resolveDefaultLangPath();
  const targetMode  = options.lang ?? 'auto';
  const onProgress  = options.onProgress;
  const signal      = options.signal;

  // Reject immediately if already aborted
  throwIfAborted(signal);

  onProgress?.(5, 'Preprocessing image…');

  // 1. Preprocess
  const preprocessOpts: PreprocessOptions =
    typeof options.preprocess === 'object' ? options.preprocess : {};

  let preprocessed;
  try {
    preprocessed = await preprocessImage(imageSource, preprocessOpts);
  } catch (err) {
    if (err instanceof UnreadableImageError) throw err;
    throw new UnreadableImageError(
      `Image preprocessing failed: ${err instanceof Error ? err.message : String(err)}`,
      { cause: err }
    );
  }

  throwIfAborted(signal);

  let detectedLanguage: SupportedScript = 'eng';

  // 2. Language detection (first pass with eng only — fast, single model)
  if (targetMode === 'auto') {
    onProgress?.(10, 'Analyzing script (first-pass eng)…');

    const quickCanvas = createDownscaledPassCanvas(preprocessed.canvas);

    const detectionWorker = await getOrInitWorker(
      'eng',
      langPath,
      (p) => onProgress?.(10 + Math.round(p * 15), 'Script detection…')
    );

    throwIfAborted(signal);

    try {
      const quickResult = await detectionWorker.recognize(quickCanvas, {}, { text: true });
      throwIfAborted(signal);

      const scriptCounts = countScriptCharacters(quickResult.data.text ?? '');
      detectedLanguage = pickDominantScript(scriptCounts);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      if ((err as BaseOCRError).code) throw err;
      throw new WorkerFailureError(
        `Language detection pass failed: ${err instanceof Error ? err.message : String(err)}`,
        { cause: err }
      );
    }
  } else {
    detectedLanguage = targetMode;
  }

  // 3. Full OCR pass
  onProgress?.(30, `Running OCR with [${detectedLanguage}]…`);

  const worker = await getOrInitWorker(
    detectedLanguage,
    langPath,
    (p) => onProgress?.(30 + Math.round(p * 65), `Extracting text…`)
  );

  throwIfAborted(signal);

  try {
    const fullResult = await worker.recognize(
      preprocessed.canvas,
      {},
      { text: true, blocks: true }
    );

    throwIfAborted(signal);

    const page = fullResult.data;
    const rawText = (page.text ?? '').trim();
    const words = extractWordsFromPage(page);

    const overallConfidence =
      typeof page.confidence === 'number' && page.confidence > 0
        ? Math.round(page.confidence)
        : words.length > 0
          ? Math.round(words.reduce((acc, w) => acc + w.confidence, 0) / words.length)
          : 0;

    onProgress?.(100, 'OCR complete');

    return { rawText, words, detectedLanguage, overallConfidence };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    if ((err as BaseOCRError).code) throw err;
    throw new WorkerFailureError(
      `Full OCR extraction failed: ${err instanceof Error ? err.message : String(err)}`,
      { cause: err }
    );
  }
}

/**
 * Terminates the active Tesseract Web Worker and frees all associated memory.
 * Safe to call even when no worker is running.
 */
export async function terminateOCREngine(): Promise<void> {
  if (activeWorker) {
    await activeWorker.terminate();
    activeWorker = null;
    currentLoadedLanguage = null;
    currentLangPath = null;
  }
}

export const ocrEngine = {
  recognize: recognizeText,
  terminate: terminateOCREngine,
  countScriptCharacters,
  pickDominantScript,
};

export default ocrEngine;
