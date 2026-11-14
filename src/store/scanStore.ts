/**
 * src/store/scanStore.ts
 *
 * Module-level reactive store for the scan pipeline.
 * Holds uploaded images, OCR result, and extracted ingredients.
 * Subscribers are notified on every mutation so components can re-render.
 *
 * No React dependency — importable by any module.
 */

import type { OCRResult } from '../ocr/ocrEngine';
import type { ExtractResult } from '../ocr/extractIngredients';

export interface ScanImage {
  /** Unique key within the session */
  id: string;
  /** User-visible filename */
  name: string;
  /** Object URL created from the File — revoke on removal */
  previewUrl: string;
  /** Original File object (kept for OCR) */
  file: File;
}

export interface ScanState {
  images: ScanImage[];
  /** Progress 0–100 during OCR; null when idle */
  progress: number | null;
  progressStatus: string;
  /** Whether a scan is currently running */
  scanning: boolean;
  /** OCR result that contained an ingredient list (best image) */
  ocrResult: OCRResult | null;
  /** Extracted ingredients and nutrition from the winning OCR pass */
  extractResult: ExtractResult | null;
  /** User-facing error message; null when clear */
  error: string | null;
}

type Listener = (state: ScanState) => void;

function createScanStore() {
  let state: ScanState = {
    images: [],
    progress: null,
    progressStatus: '',
    scanning: false,
    ocrResult: null,
    extractResult: null,
    error: null,
  };

  const listeners = new Set<Listener>();

  function getState(): ScanState {
    return state;
  }

  function setState(patch: Partial<ScanState>): void {
    state = { ...state, ...patch };
    listeners.forEach((l) => l(state));
  }

  function subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  function addImage(img: ScanImage): void {
    setState({ images: [...state.images, img], error: null });
  }

  function removeImage(id: string): void {
    const removed = state.images.find((i) => i.id === id);
    if (removed) URL.revokeObjectURL(removed.previewUrl);
    setState({ images: state.images.filter((i) => i.id !== id) });
  }

  function clearImages(): void {
    state.images.forEach((i) => URL.revokeObjectURL(i.previewUrl));
    setState({ images: [] });
  }

  function setProgress(progress: number, status: string): void {
    setState({ progress, progressStatus: status });
  }

  function setResult(ocr: OCRResult, extract: ExtractResult): void {
    setState({
      scanning: false,
      progress: 100,
      ocrResult: ocr,
      extractResult: extract,
      error: null,
    });
  }

  function setError(message: string): void {
    setState({ scanning: false, progress: null, error: message });
  }

  function beginScan(): void {
    setState({
      scanning: true,
      progress: 0,
      progressStatus: 'Starting…',
      ocrResult: null,
      extractResult: null,
      error: null,
    });
  }

  function reset(): void {
    state.images.forEach((i) => URL.revokeObjectURL(i.previewUrl));
    state = {
      images: [],
      progress: null,
      progressStatus: '',
      scanning: false,
      ocrResult: null,
      extractResult: null,
      error: null,
    };
    listeners.forEach((l) => l(state));
  }

  return {
    getState,
    subscribe,
    addImage,
    removeImage,
    clearImages,
    setProgress,
    setResult,
    setError,
    beginScan,
    setState,
    reset,
  };
}

export const scanStore = createScanStore();

