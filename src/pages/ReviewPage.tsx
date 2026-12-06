/**
 * ReviewPage.tsx
 *
 * Step 2 of 3 — "Review & Verify OCR"
 *
 * Matches design/review/code.html + screenshot.png, inside AppShell.
 *
 * Layout:
 *   Full-width stepper ribbon (top)
 *   Page header (breadcrumb + title + re-run button)
 *   12-col grid:
 *     Left  lg:col-span-5 — photo + bbox overlay + confidence legend
 *     Right lg:col-span-7 — editable ingredient workspace + tripwire alerts
 *   Sticky bottom action bar
 *
 * Rules:
 * - No fabricated data, no sample product names, no FSSAI/NDHM badges.
 * - Tripwire block only shown when real allergy matches exist.
 * - All ingredient chips come from OCR extract result / local editable state.
 * - Confidence constants imported from src/ocr/confidenceThresholds.ts.
 * - Re-run OCR uses same pipeline as ScanPage (recognizeText + extractIngredients).
 */

import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
  useId,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getProfile } from '../services/profile';
import { recognizeText } from '../ocr/ocrEngine';
import { extractIngredients } from '../ocr/extractIngredients';
import { recognizeIngredients, nlpResultToIngredientItems } from '../services/nlpService';
import { scanStore } from '../store/scanStore';
import type { ScanState } from '../store/scanStore';
import type { OCRBoundingBox, OCRResult } from '../ocr/ocrEngine';
import type { ExtractResult, IngredientItem } from '../ocr/extractIngredients';
import { CONFIDENCE_HIGH, CONFIDENCE_MEDIUM } from '../ocr/confidenceThresholds';

// ---------------------------------------------------------------------------
// useScanStore — subscribe to the module-level store
// ---------------------------------------------------------------------------

function useScanStore(): ScanState {
  const [state, setState] = React.useState<ScanState>(() => scanStore.getState());
  useEffect(() => {
    const unsub = scanStore.subscribe((s) => setState({ ...s }));
    return unsub;
  }, []);
  return state;
}

// ---------------------------------------------------------------------------
// Local editable ingredient type
// ---------------------------------------------------------------------------

interface EditableIngredient {
  id: string;
  name: string;
  confidence: number | null;
  bbox: OCRBoundingBox | null;
  isManuallyAdded: boolean;
  isEditing: boolean;
  canonicalName?: string;
  additiveCode?: string | null;
  isUncertain?: boolean;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

let _editableCounter = 0;
function makeId(): string {
  return `ing-${Date.now()}-${++_editableCounter}`;
}

function flattenIngredients(items: IngredientItem[]): EditableIngredient[] {
  const out: EditableIngredient[] = [];
  for (const item of items) {
    out.push({
      id: makeId(),
      name: item.name,
      confidence: item.confidence,
      bbox: item.bbox,
      isManuallyAdded: false,
      isEditing: false,
      canonicalName: item.canonicalName,
      additiveCode: item.additiveCode,
      isUncertain: item.isUncertain,
    });
    if (item.children.length > 0) {
      out.push(...flattenIngredients(item.children));
    }
  }
  return out;
}

function confidenceTier(c: number | null): 'high' | 'medium' | 'low' {
  if (c === null) return 'low';
  if (c >= CONFIDENCE_HIGH) return 'high';
  if (c >= CONFIDENCE_MEDIUM) return 'medium';
  return 'low';
}

/** Format a Date as HH:MM:SS for display */
function formatTime(d: Date): string {
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

// ---------------------------------------------------------------------------
// BBoxOverlay — draws OCR word bboxes on a canvas over the photo
// ---------------------------------------------------------------------------

interface BBoxOverlayProps {
  imageUrl: string;
  words: OCRResult['words'];
  sectionText: string;
}

const BBoxOverlay: React.FC<BBoxOverlayProps> = ({ imageUrl, words, sectionText }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  const sectionWords = useMemo(() => {
    const lower = sectionText.toLowerCase();
    return words.filter((w) => lower.includes(w.text.toLowerCase()) && w.text.trim().length > 1);
  }, [words, sectionText]);

  const drawBoxes = useCallback(() => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img || img.naturalWidth === 0) return;

    canvas.width = img.clientWidth;
    canvas.height = img.clientHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const scaleX = img.clientWidth / img.naturalWidth;
    const scaleY = img.clientHeight / img.naturalHeight;

    ctx.strokeStyle = 'rgba(76, 175, 80, 0.85)';
    ctx.lineWidth = 1.5;

    for (const word of sectionWords) {
      const x = word.bbox.x0 * scaleX;
      const y = word.bbox.y0 * scaleY;
      const w = (word.bbox.x1 - word.bbox.x0) * scaleX;
      const h = (word.bbox.y1 - word.bbox.y0) * scaleY;
      ctx.strokeRect(x, y, w, h);
    }
  }, [sectionWords]);

  useEffect(() => {
    const img = imgRef.current;
    if (!img) return;
    img.onload = drawBoxes;
    if (img.complete && img.naturalWidth > 0) drawBoxes();
  }, [imageUrl, drawBoxes]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ro = new ResizeObserver(drawBoxes);
    ro.observe(canvas.parentElement ?? canvas);
    return () => ro.disconnect();
  }, [drawBoxes]);

  return (
    <div className="relative w-full h-full">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={imgRef}
        src={imageUrl}
        alt="Scanned label"
        className="absolute inset-0 w-full h-full object-contain"
        onLoad={drawBoxes}
      />
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none"
      />
    </div>
  );
};

// ---------------------------------------------------------------------------
// IngredientChip — a single editable ingredient row
// ---------------------------------------------------------------------------

interface ChipProps {
  item: EditableIngredient;
  onDelete: (id: string) => void;
  onRename: (id: string, newName: string) => void;
}

const IngredientChip: React.FC<ChipProps> = ({ item, onDelete, onRename }) => {
  const tier = confidenceTier(item.confidence);
  const [draft, setDraft] = useState(item.name);
  const inputId = useId();

  if (item.isEditing) {
    return (
      <div className="flex items-center gap-2 px-3 py-1.5 bg-surface-container rounded-xl border border-primary/40">
        <input
          id={inputId}
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onRename(item.id, draft.trim() || item.name);
            if (e.key === 'Escape') onRename(item.id, item.name);
          }}
          autoFocus
          className="flex-1 bg-transparent text-on-surface font-body-sm text-body-sm focus:outline-none"
        />
        <button
          type="button"
          onClick={() => onRename(item.id, draft.trim() || item.name)}
          className="text-primary text-[11px] font-label-sm hover:underline"
        >
          Save
        </button>
      </div>
    );
  }

  if (tier === 'low') {
    return (
      <div className="bg-error-container/20 rounded-xl p-space-md flex flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-tertiary flex-shrink-0" />
          <span className="flex-1 font-label-md text-label-md text-on-surface">
            {item.name}
            {item.canonicalName && item.canonicalName !== 'unknown' && item.canonicalName.toLowerCase() !== item.name.toLowerCase() && (
              <span className="ml-1.5 text-[11px] text-primary/75 italic">({item.canonicalName})</span>
            )}
          </span>
          {item.additiveCode && (
            <span className="px-1.5 py-0.5 rounded text-[10px] bg-secondary-container text-on-secondary-container font-mono">
              {item.additiveCode}
            </span>
          )}
          {item.isUncertain && (
            <span className="px-1.5 py-0.5 rounded text-[10px] bg-amber-500/15 text-amber-700 dark:text-amber-300 font-medium">
              Uncertain
            </span>
          )}
          {item.confidence !== null && (
            <span className="text-[11px] font-label-sm text-on-surface-variant opacity-70">
              {item.confidence}%
            </span>
          )}
          <button
            type="button"
            onClick={() => onDelete(item.id)}
            aria-label={`Remove ${item.name}`}
            className="text-on-surface-variant hover:text-tertiary transition-colors text-[16px] leading-none"
          >
            ×
          </button>
        </div>
        <p className="font-body-sm text-[11px] text-on-surface-variant pl-5">
          Low confidence read — please verify this ingredient.
        </p>
      </div>
    );
  }

  if (tier === 'medium') {
    return (
      <div className="flex items-center gap-2 bg-surface-container-low rounded-xl px-3 py-2">
        <span className="w-2 h-2 rounded-full bg-secondary flex-shrink-0" />
        <span className="flex-1 font-label-md text-label-md text-on-surface">
          {item.name}
          {item.canonicalName && item.canonicalName !== 'unknown' && item.canonicalName.toLowerCase() !== item.name.toLowerCase() && (
            <span className="ml-1.5 text-[11px] text-primary/75 italic">({item.canonicalName})</span>
          )}
        </span>
        {item.additiveCode && (
          <span className="px-1.5 py-0.5 rounded text-[10px] bg-secondary-container text-on-secondary-container font-mono">
            {item.additiveCode}
          </span>
        )}
        {item.isUncertain && (
          <span className="px-1.5 py-0.5 rounded text-[10px] bg-amber-500/15 text-amber-700 dark:text-amber-300 font-medium">
            Uncertain
          </span>
        )}
        {item.confidence !== null && (
          <span className="text-[11px] font-label-sm text-on-surface-variant opacity-70">
            {item.confidence}%
          </span>
        )}
        <button
          type="button"
          onClick={() => onDelete(item.id)}
          aria-label={`Remove ${item.name}`}
          className="text-on-surface-variant hover:text-secondary transition-colors text-[16px] leading-none"
        >
          ×
        </button>
      </div>
    );
  }

  // high
  return (
    <div className="flex items-center gap-2 bg-surface-container rounded-full px-3 py-1.5">
      <span className="w-2 h-2 rounded-full bg-primary flex-shrink-0" />
      <span className="flex-1 font-label-md text-label-md text-on-surface">
        {item.name}
        {item.canonicalName && item.canonicalName !== 'unknown' && item.canonicalName.toLowerCase() !== item.name.toLowerCase() && (
          <span className="ml-1.5 text-[11px] text-primary/75 italic">({item.canonicalName})</span>
        )}
      </span>
      {item.additiveCode && (
        <span className="px-1.5 py-0.5 rounded text-[10px] bg-secondary-container text-on-secondary-container font-mono">
          {item.additiveCode}
        </span>
      )}
      {item.confidence !== null && (
        <span className="text-[11px] font-label-sm text-on-surface-variant opacity-70">
          {item.confidence}%
        </span>
      )}
      <button
        type="button"
        onClick={() => onDelete(item.id)}
        aria-label={`Remove ${item.name}`}
        className="text-on-surface-variant hover:text-primary transition-colors text-[16px] leading-none"
      >
        ×
      </button>
    </div>
  );
};

// ---------------------------------------------------------------------------
// ActiveProfilePill — right side of stepper ribbon
// ---------------------------------------------------------------------------

interface ProfilePillProps {
  userId: string | undefined;
  userName: string | undefined;
}

const ActiveProfilePill: React.FC<ProfilePillProps> = ({ userId, userName }) => {
  const navigate = useNavigate();
  const profile = userId ? getProfile(userId) : null;

  if (!userId || !userName) return null;

  const conditionCount =
    (profile?.conditions?.length ?? 0) + (profile?.allergies?.length ?? 0);

  return (
    <div className="flex items-center gap-2">
      <span className="w-2 h-2 rounded-full bg-secondary-container animate-pulse" />
      <span className="font-label-md text-label-md text-on-surface">{userName}</span>
      {conditionCount > 0 && (
        <span className="px-2 py-0.5 rounded-full bg-error-container text-on-error-container font-label-sm text-[11px]">
          {conditionCount} flag{conditionCount !== 1 ? 's' : ''}
        </span>
      )}
      <button
        type="button"
        onClick={() => navigate('/onboarding')}
        className="font-label-sm text-[11px] text-primary hover:underline"
      >
        Switch
      </button>
    </div>
  );
};

// ---------------------------------------------------------------------------
// ReviewPage
// ---------------------------------------------------------------------------

export const ReviewPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const scan = useScanStore();

  // Stable scan time captured on first mount
  const scanTimeRef = useRef<string>(formatTime(new Date()));

  // Local editable ingredient list (copy from store on mount / on re-run)
  const [localIngredients, setLocalIngredients] = useState<EditableIngredient[]>(() => {
    const ext = scanStore.getState().extractResult;
    if (ext?.found) return flattenIngredients(ext.ingredients);
    return [];
  });

  // Add-ingredient input
  const [addText, setAddText] = useState('');

  // Re-run OCR state
  const [rerunning, setRerunning] = useState(false);
  const [rerunProgress, setRerunProgress] = useState(0);
  const rerunAbortRef = useRef<AbortController | null>(null);

  // Sync local ingredients when extract result changes (e.g. after re-run)
  useEffect(() => {
    if (scan.extractResult?.found) {
      setLocalIngredients(flattenIngredients(scan.extractResult.ingredients));
    }
  }, [scan.extractResult]);

  // Load profile for tripwire matching
  const profile = user ? getProfile(user.id) : null;

  // ---------------------------------------------------------------------------
  // Confidence counts (live from local state)
  // ---------------------------------------------------------------------------
  const countHigh = localIngredients.filter((i) => confidenceTier(i.confidence) === 'high').length;
  const countMedium = localIngredients.filter((i) => confidenceTier(i.confidence) === 'medium').length;
  const countLow = localIngredients.filter((i) => confidenceTier(i.confidence) === 'low').length;

  // Tiered lists (order: low first for visibility, medium, high)
  const lowTier = localIngredients.filter((i) => confidenceTier(i.confidence) === 'low');
  const mediumTier = localIngredients.filter((i) => confidenceTier(i.confidence) === 'medium');
  const highTier = localIngredients.filter((i) => confidenceTier(i.confidence) === 'high');

  // ---------------------------------------------------------------------------
  // Allergy tripwire matching
  // ---------------------------------------------------------------------------
  const allergyMatches = useMemo<{ allergy: string; matchedIngredients: string[] }[]>(() => {
    if (!profile?.allergies?.length) return [];
    return profile.allergies
      .map((allergy) => ({
        allergy,
        matchedIngredients: localIngredients
          .filter((ing) => ing.name.toLowerCase().includes(allergy.toLowerCase()))
          .map((ing) => ing.name),
      }))
      .filter((m) => m.matchedIngredients.length > 0);
  }, [localIngredients, profile?.allergies]);

  // ---------------------------------------------------------------------------
  // Ingredient CRUD
  // ---------------------------------------------------------------------------
  const deleteIngredient = useCallback((id: string) => {
    setLocalIngredients((prev) => prev.filter((i) => i.id !== id));
  }, []);

  const startEdit = useCallback((id: string) => {
    setLocalIngredients((prev) =>
      prev.map((i) => (i.id === id ? { ...i, isEditing: true } : { ...i, isEditing: false }))
    );
  }, []);

  const commitRename = useCallback((id: string, newName: string) => {
    setLocalIngredients((prev) =>
      prev.map((i) => (i.id === id ? { ...i, name: newName, isEditing: false } : i))
    );
  }, []);

  const addIngredient = useCallback(() => {
    const name = addText.trim();
    if (!name) return;
    setLocalIngredients((prev) => [
      ...prev,
      {
        id: makeId(),
        name,
        confidence: null,
        bbox: null,
        isManuallyAdded: true,
        isEditing: false,
      },
    ]);
    setAddText('');
  }, [addText]);

  const [isEnhancing, setIsEnhancing] = useState(false);

  const resetToRaw = useCallback(() => {
    if (scan.extractResult?.found) {
      setLocalIngredients(flattenIngredients(scan.extractResult.ingredients));
    }
  }, [scan.extractResult]);

  const enhanceWithAi = useCallback(async () => {
    if (localIngredients.length === 0 || isEnhancing) return;
    setIsEnhancing(true);
    try {
      const combinedText = localIngredients.map((i) => i.name).join(', ');
      const result = await recognizeIngredients(combinedText);
      if (result.ingredients && result.ingredients.length > 0) {
        const enhanced: EditableIngredient[] = result.ingredients.map((item) => ({
          id: makeId(),
          name: item.originalText,
          confidence: item.confidence,
          bbox: null,
          isManuallyAdded: false,
          isEditing: false,
          canonicalName: item.canonicalName,
          additiveCode: item.additiveCode,
          isUncertain: item.isUncertain,
        }));
        setLocalIngredients(enhanced);
      }
    } catch (err) {
      console.warn('AI enhancement failed:', err);
    } finally {
      setIsEnhancing(false);
    }
  }, [localIngredients, isEnhancing]);

  // ---------------------------------------------------------------------------
  // Re-run OCR
  // ---------------------------------------------------------------------------
  const rerunOCR = useCallback(async () => {
    const images = scanStore.getState().images;
    if (!images.length) return;

    rerunAbortRef.current?.abort();
    const abort = new AbortController();
    rerunAbortRef.current = abort;
    setRerunning(true);
    setRerunProgress(0);
    scanTimeRef.current = formatTime(new Date());

    try {
      let bestOCR: OCRResult | null = null;
      let bestExtract: ExtractResult | null = null;

      for (let i = 0; i < images.length; i++) {
        if (abort.signal.aborted) break;
        const ocr = await recognizeText(images[i].file, {
          lang: 'auto',
          onProgress: (p) => setRerunProgress(Math.round((i * 100 + p) / images.length)),
          signal: abort.signal,
        });
        const extract = extractIngredients(ocr.rawText, ocr.words);
        if (extract.found && (!bestExtract || !bestExtract.found)) {
          bestOCR = ocr;
          bestExtract = extract;
        }
        if (!bestOCR) {
          bestOCR = ocr;
          bestExtract = extract;
        }
      }

      if (bestOCR && bestExtract) {
        if (bestExtract.found) {
          try {
            const textToProcess = bestExtract.sectionText || bestOCR.rawText;
            const nlpResult = await recognizeIngredients(textToProcess);
            if (nlpResult.ingredients && nlpResult.ingredients.length > 0) {
              bestExtract = {
                ...bestExtract,
                ingredients: nlpResultToIngredientItems(nlpResult),
              };
            }
          } catch (nlpErr) {
            console.warn('[ReviewPage] AI re-run fallback:', nlpErr);
          }
        }
        scanStore.setResult(bestOCR, bestExtract);
      }
    } catch {
      // Aborted or failed — leave existing result in place
    } finally {
      if (!abort.signal.aborted) {
        setRerunning(false);
        setRerunProgress(100);
      }
    }
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      rerunAbortRef.current?.abort();
    };
  }, []);

  // ---------------------------------------------------------------------------
  // Confirm and proceed
  // ---------------------------------------------------------------------------
  const confirmAndProceed = useCallback(() => {
    const ext = scan.extractResult;
    if (!ext?.found) return;

    // Rebuild IngredientItem[] from local editable state
    const rebuilt: IngredientItem[] = localIngredients.map((i) => ({
      name: i.name,
      children: [],
      confidence: i.confidence,
      bbox: i.bbox,
      canonicalName: i.canonicalName,
      additiveCode: i.additiveCode,
      isUncertain: i.isUncertain,
    }));

    scanStore.setState({
      extractResult: {
        ...ext,
        ingredients: rebuilt,
      },
    });

    navigate('/result');
  }, [scan.extractResult, localIngredients, navigate]);

  // ---------------------------------------------------------------------------
  // Edge cases
  // ---------------------------------------------------------------------------
  if (!scan.extractResult && !scan.scanning) {
    return (
      <div className="max-w-7xl mx-auto px-gutter py-space-xl flex flex-col items-center gap-6">
        <span className="material-symbols-outlined text-[48px] text-on-surface-variant">
          image_not_supported
        </span>
        <p className="font-body-md text-on-surface-variant text-center">
          No scan result found. Please scan a label first.
        </p>
        <button
          type="button"
          onClick={() => navigate('/scan')}
          className="h-10 px-6 rounded-xl bg-primary text-on-primary font-label-md text-label-md"
        >
          Go to Scanner
        </button>
      </div>
    );
  }

  if (scan.extractResult && !scan.extractResult.found) {
    return (
      <div className="max-w-7xl mx-auto px-gutter py-space-xl flex flex-col items-center gap-6">
        <span className="material-symbols-outlined text-[48px] text-on-surface-variant">
          no_photography
        </span>
        <p className="font-headline-sm text-headline-sm text-on-surface">
          No ingredient list detected
        </p>
        <p className="font-body-md text-on-surface-variant text-center max-w-md">
          {scan.extractResult.reason}
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => navigate('/scan')}
            className="h-10 px-6 rounded-xl bg-primary text-on-primary font-label-md text-label-md"
          >
            Retake Photo
          </button>
        </div>
      </div>
    );
  }

  const hasImage = scan.images.length > 0;
  const imageUrl = hasImage ? scan.images[0].previewUrl : null;
  const ocrResult = scan.ocrResult;
  const extractFound = scan.extractResult?.found ? scan.extractResult : null;

  // ---------------------------------------------------------------------------
  // Main render
  // ---------------------------------------------------------------------------
  return (
    <div className="flex flex-col min-h-screen">

      {/* ================================================================ */}
      {/* STEPPER RIBBON                                                   */}
      {/* ================================================================ */}
      <div className="bg-surface-container-low border-b border-surface-variant">
        <div className="max-w-7xl mx-auto px-gutter-mobile md:px-gutter py-space-md flex items-center justify-between gap-4 flex-wrap">

          {/* Steps */}
          <div className="flex items-center gap-space-md flex-wrap">
            {/* Step 1 — done */}
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-full bg-primary-container flex items-center justify-center flex-shrink-0">
                <span className="material-symbols-outlined text-[14px] text-on-primary-container">
                  check
                </span>
              </div>
              <span className="font-label-sm text-label-sm text-on-surface-variant line-through hidden sm:inline">
                1. Capture Label
              </span>
            </div>

            <span className="text-on-surface-variant opacity-40 hidden sm:inline">›</span>

            {/* Step 2 — current */}
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-full bg-primary flex items-center justify-center flex-shrink-0">
                <span className="font-label-sm text-on-primary text-[12px] font-bold">2</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-label-md text-label-md text-primary font-semibold hidden sm:inline">
                  2. Review &amp; Verify OCR
                </span>
                <span className="px-1.5 py-0.5 rounded-full bg-primary-fixed text-on-primary-fixed-variant font-label-sm text-[10px]">
                  Current
                </span>
              </div>
            </div>

            <span className="text-on-surface-variant opacity-40 hidden sm:inline">›</span>

            {/* Step 3 — upcoming */}
            <div className="flex items-center gap-2 opacity-60">
              <div className="w-7 h-7 rounded-full bg-surface-variant flex items-center justify-center flex-shrink-0">
                <span className="font-label-sm text-on-surface-variant text-[12px]">3</span>
              </div>
              <span className="font-label-sm text-label-sm text-on-surface-variant hidden sm:inline">
                3. Clinical Suitability Report
              </span>
            </div>
          </div>

          {/* Profile pill */}
          <ActiveProfilePill userId={user?.id} userName={user?.name} />
        </div>
      </div>

      {/* ================================================================ */}
      {/* PAGE HEADER                                                      */}
      {/* ================================================================ */}
      <div className="max-w-7xl mx-auto px-gutter-mobile md:px-gutter pt-space-xl pb-space-lg w-full">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex flex-col gap-1">
            <span className="font-label-sm text-label-sm text-on-surface-variant">
              Stage 2 of 3 &bull; Optical Verification
            </span>
            <h1 className="font-display-hero text-on-surface leading-tight">
              Review Extracted Ingredients
            </h1>
            {user && (
              <p className="font-body-md text-body-md text-on-surface-variant mt-1">
                {user.name ? `Hi ${user.name.split(' ')[0]}, confirm` : 'Confirm'} the
                detected ingredients before analysis. Edit or remove any misread items.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={rerunOCR}
            disabled={rerunning || !hasImage}
            className="flex items-center gap-1.5 h-10 px-4 rounded-xl border border-outline-variant bg-surface-container-lowest text-on-surface font-label-md text-label-md hover:bg-surface-container transition-colors disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[16px]">refresh</span>
            {rerunning ? `Re-running… ${rerunProgress}%` : 'Re-run OCR'}
          </button>
        </div>

        {/* Re-run progress bar */}
        {rerunning && (
          <div className="mt-3 h-1 w-full rounded-full bg-surface-container overflow-hidden">
            <div
              className="h-full bg-primary transition-all duration-300"
              style={{ width: `${rerunProgress}%` }}
            />
          </div>
        )}
      </div>

      {/* ================================================================ */}
      {/* 12-COL GRID                                                      */}
      {/* ================================================================ */}
      <div className="max-w-7xl mx-auto px-gutter-mobile md:px-gutter pb-32 w-full">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-xl items-start">

          {/* ============================================================ */}
          {/* LEFT COLUMN — photo + legend                                 */}
          {/* ============================================================ */}
          <div className="lg:col-span-5 flex flex-col gap-space-lg">

            {/* Photo card */}
            <div className="bg-surface-container-lowest rounded-2xl shadow-sm overflow-hidden">
              <div className="flex items-center justify-between px-space-lg py-space-md border-b border-surface-container">
                <span className="font-label-md text-label-md text-on-surface-variant">
                  Source Package Scan
                </span>
                <span className="material-symbols-outlined text-[20px] text-on-surface-variant">
                  zoom_in
                </span>
              </div>

              {/* Image + overlay */}
              <div className="relative aspect-[4/5] bg-surface-container">
                {imageUrl ? (
                  ocrResult && extractFound ? (
                    <BBoxOverlay
                      imageUrl={imageUrl}
                      words={ocrResult.words}
                      sectionText={extractFound.sectionText}
                    />
                  ) : (
                    // No OCR yet — show plain image
                    <img
                      src={imageUrl}
                      alt="Scanned label"
                      className="absolute inset-0 w-full h-full object-contain"
                    />
                  )
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-on-surface-variant gap-2">
                    <span className="material-symbols-outlined text-[40px]">image</span>
                    <span className="font-body-sm text-body-sm">No image</span>
                  </div>
                )}

                {/* OCR badges — top left */}
                {ocrResult && (
                  <div className="absolute top-3 left-3 flex flex-col gap-1.5">
                    <span className="px-2 py-1 rounded-lg bg-surface-container-lowest/90 font-label-sm text-[11px] text-on-surface backdrop-blur-sm">
                      {ocrResult.detectedLanguage}
                    </span>
                    <span className="px-2 py-1 rounded-lg bg-primary/95 text-on-primary font-label-sm text-[11px] backdrop-blur-sm">
                      {ocrResult.overallConfidence}% conf.
                    </span>
                  </div>
                )}

                {/* Retake button — bottom */}
                <div className="absolute bottom-3 inset-x-3 flex justify-center">
                  <button
                    type="button"
                    onClick={() => navigate('/scan')}
                    className="flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-surface-container-lowest/90 text-on-surface font-label-sm text-[12px] backdrop-blur-sm hover:bg-surface-container transition-colors"
                  >
                    <span className="material-symbols-outlined text-[14px]">redo</span>
                    Retake Photo
                  </button>
                </div>
              </div>

              {/* Metadata strip */}
              <div className="flex items-center justify-between px-space-lg py-space-sm border-t border-surface-container">
                <div className="flex items-center gap-1.5 text-on-surface-variant">
                  <span className="material-symbols-outlined text-[14px]">schedule</span>
                  <span className="font-label-sm text-[11px]">{scanTimeRef.current}</span>
                </div>
                <span className="font-label-sm text-[11px] text-on-surface-variant">
                  Tesseract.js
                </span>
              </div>
            </div>

            {/* Confidence legend */}
            <div className="bg-surface-container-lowest rounded-2xl shadow-sm p-space-lg flex flex-col gap-space-md">
              <h2 className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider text-[11px]">
                Confidence Legend
              </h2>
              <div className="grid grid-cols-3 gap-3">
                {/* High */}
                <div className="flex flex-col items-center gap-1.5 p-3 bg-surface-container rounded-xl">
                  <span className="w-3 h-3 rounded-full bg-primary" />
                  <span className="font-label-sm text-[11px] text-on-surface-variant text-center">
                    ≥{CONFIDENCE_HIGH}%
                  </span>
                  <span className="font-headline-sm text-headline-sm text-on-surface">{countHigh}</span>
                  <span className="font-label-sm text-[10px] text-on-surface-variant">High</span>
                </div>
                {/* Medium */}
                <div className="flex flex-col items-center gap-1.5 p-3 bg-surface-container rounded-xl">
                  <span className="w-3 h-3 rounded-full bg-secondary" />
                  <span className="font-label-sm text-[11px] text-on-surface-variant text-center">
                    {CONFIDENCE_MEDIUM}–{CONFIDENCE_HIGH - 1}%
                  </span>
                  <span className="font-headline-sm text-headline-sm text-on-surface">{countMedium}</span>
                  <span className="font-label-sm text-[10px] text-on-surface-variant">Medium</span>
                </div>
                {/* Low */}
                <div className="flex flex-col items-center gap-1.5 p-3 bg-surface-container rounded-xl">
                  <span className="w-3 h-3 rounded-full bg-tertiary" />
                  <span className="font-label-sm text-[11px] text-on-surface-variant text-center">
                    &lt;{CONFIDENCE_MEDIUM}%
                  </span>
                  <span className="font-headline-sm text-headline-sm text-on-surface">{countLow}</span>
                  <span className="font-label-sm text-[10px] text-on-surface-variant">Low / Flag</span>
                </div>
              </div>
              <p className="font-body-sm text-[11px] text-on-surface-variant leading-relaxed">
                Low-confidence ingredients should be verified manually before clinical analysis.
              </p>
            </div>
          </div>

          {/* ============================================================ */}
          {/* RIGHT COLUMN — ingredient workspace                          */}
          {/* ============================================================ */}
          <div className="lg:col-span-7 flex flex-col gap-space-lg">

            {/* Workspace card */}
            <div className="bg-surface-container-lowest rounded-2xl shadow-sm overflow-hidden">
              <div className="flex items-center justify-between px-space-lg py-space-md border-b border-surface-container">
                <div className="flex items-center gap-2">
                  <h2 className="font-headline-sm text-headline-sm text-on-surface">
                    Extracted Ingredient List
                  </h2>
                  <span className="px-2 py-0.5 rounded-full bg-surface-container text-primary font-label-sm text-[11px]">
                    {localIngredients.length}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={enhanceWithAi}
                    disabled={isEnhancing || localIngredients.length === 0}
                    className="flex items-center gap-1 font-label-sm text-[11px] text-primary hover:underline transition-colors disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-[14px]">auto_awesome</span>
                    {isEnhancing ? 'Standardizing…' : 'AI Standardize'}
                  </button>
                  <button
                    type="button"
                    onClick={resetToRaw}
                    className="font-label-sm text-[11px] text-on-surface-variant hover:text-primary transition-colors"
                  >
                    Reset to raw
                  </button>
                </div>
              </div>

              {/* Hint */}
              <div className="px-space-lg pt-space-sm pb-1">
                <p className="font-body-sm text-[11px] text-on-surface-variant">
                  Click × to remove misidentified text. Click on a name to edit it inline.
                </p>
              </div>

              {/* Ingredient tiers */}
              <div className="px-space-lg py-space-md flex flex-col gap-space-lg">

                {localIngredients.length === 0 && (
                  <p className="font-body-sm text-body-sm text-on-surface-variant text-center py-6">
                    No ingredients parsed yet. Try re-running OCR or add ingredients manually.
                  </p>
                )}

                {/* LOW tier — shown first (safety) */}
                {lowTier.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <span className="font-label-sm text-[11px] text-tertiary uppercase tracking-wider">
                      Low confidence — verify ({lowTier.length})
                    </span>
                    <div className="flex flex-col gap-2">
                      {lowTier.map((item) => (
                        <div key={item.id} role="button" tabIndex={0} onDoubleClick={() => startEdit(item.id)} onKeyDown={(e) => { if (e.key === 'Enter') startEdit(item.id); }}>
                          <IngredientChip
                            item={item}
                            onDelete={deleteIngredient}
                            onRename={commitRename}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* MEDIUM tier */}
                {mediumTier.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <span className="font-label-sm text-[11px] text-secondary uppercase tracking-wider">
                      Medium confidence ({mediumTier.length})
                    </span>
                    <div className="flex flex-col gap-2">
                      {mediumTier.map((item) => (
                        <div key={item.id} role="button" tabIndex={0} onDoubleClick={() => startEdit(item.id)} onKeyDown={(e) => { if (e.key === 'Enter') startEdit(item.id); }}>
                          <IngredientChip
                            item={item}
                            onDelete={deleteIngredient}
                            onRename={commitRename}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* HIGH tier */}
                {highTier.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <span className="font-label-sm text-[11px] text-primary uppercase tracking-wider">
                      High confidence ({highTier.length})
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {highTier.map((item) => (
                        <div key={item.id} role="button" tabIndex={0} onDoubleClick={() => startEdit(item.id)} onKeyDown={(e) => { if (e.key === 'Enter') startEdit(item.id); }}>
                          <IngredientChip
                            item={item}
                            onDelete={deleteIngredient}
                            onRename={commitRename}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Add ingredient section */}
              <div className="mx-space-lg mb-space-lg bg-surface-container-low/60 rounded-xl p-space-md flex flex-col gap-space-sm">
                <span className="font-label-sm text-label-sm text-on-surface">
                  Append Missing or Obscured Ingredient
                </span>
                <div className="flex gap-2">
                  <div className="flex-1 relative">
                    <span className="material-symbols-outlined text-[16px] text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2">
                      add_circle
                    </span>
                    <input
                      type="text"
                      value={addText}
                      onChange={(e) => setAddText(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') addIngredient(); }}
                      placeholder="e.g. Soy Lecithin"
                      className="w-full h-10 pl-9 pr-3 rounded-xl border border-outline-variant bg-surface-container-lowest text-on-surface font-body-sm text-body-sm focus:outline-none focus:border-primary"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={addIngredient}
                    disabled={!addText.trim()}
                    className="h-10 px-4 rounded-xl bg-primary text-on-primary font-label-md text-label-md disabled:opacity-40"
                  >
                    Add Item
                  </button>
                </div>
                {/* Quick-add suggestions */}
                <div className="flex flex-wrap gap-2 pt-1">
                  {['Jaggery', 'Palm Stearin', 'Citric Acid INS 330', 'INS 500(ii)'].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        setLocalIngredients((prev) => [
                          ...prev,
                          {
                            id: makeId(),
                            name: s,
                            confidence: null,
                            bbox: null,
                            isManuallyAdded: true,
                            isEditing: false,
                          },
                        ]);
                      }}
                      className="px-2 py-1 rounded-full bg-surface-container text-on-surface font-label-sm text-[11px] hover:bg-surface-variant transition-colors"
                    >
                      + {s}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* ============================================================ */}
            {/* CLINICAL TRIPWIRE ALERTS — only when real allergy matches   */}
            {/* ============================================================ */}
            {allergyMatches.length > 0 && (
              <div className="border-l-4 border-tertiary bg-surface-container-lowest rounded-2xl shadow-sm p-space-lg flex flex-col gap-space-md">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-error-container flex items-center justify-center flex-shrink-0">
                    <span className="material-symbols-outlined text-[20px] text-on-error-container">
                      crisis_alert
                    </span>
                  </div>
                  <div>
                    <h3 className="font-headline-sm text-headline-sm text-on-surface">
                      {allergyMatches.length} Diagnostic Tripwire
                      {allergyMatches.length !== 1 ? 's' : ''} Detected
                      {user?.name ? ` for ${user.name.split(' ')[0]}'s Profile` : ''}
                    </h3>
                    <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
                      The following ingredients match recorded allergy keywords.
                    </p>
                  </div>
                </div>
                <div className="flex flex-col gap-2 pl-12">
                  {allergyMatches.map(({ allergy, matchedIngredients }) => (
                    <div key={allergy} className="flex flex-col gap-1">
                      <span className="font-label-sm text-[11px] text-tertiary uppercase tracking-wider">
                        Allergy: {allergy}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {matchedIngredients.map((name) => (
                          <span
                            key={name}
                            className="px-2 py-0.5 rounded-full bg-error-container text-on-error-container font-label-sm text-[11px]"
                          >
                            {name}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

          </div>
        </div>
      </div>

      {/* ================================================================ */}
      {/* STICKY BOTTOM ACTION BAR                                        */}
      {/* ================================================================ */}
      <div className="sticky bottom-0 z-40 bg-surface-container-lowest shadow-[0_-4px_20px_rgba(0,0,0,0.06)] py-space-md">
        <div className="max-w-7xl mx-auto px-gutter-mobile md:px-gutter flex items-center justify-between gap-4 flex-wrap">
          {/* Left */}
          <button
            type="button"
            onClick={() => navigate('/scan')}
            className="flex items-center gap-1.5 font-label-md text-label-md text-on-surface-variant hover:text-on-surface transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">arrow_back</span>
            Retake Label Photo
          </button>

          {/* Right */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                scanStore.reset();
                navigate('/scan');
              }}
              className="h-10 px-4 rounded-xl border border-outline-variant bg-surface-container-lowest text-on-surface font-label-md text-label-md hover:bg-surface-container transition-colors"
            >
              Discard Scan
            </button>
            <button
              type="button"
              onClick={confirmAndProceed}
              disabled={localIngredients.length === 0}
              className="flex items-center gap-2 h-10 px-5 rounded-xl bg-primary text-on-primary font-label-md text-label-md disabled:opacity-50 hover:opacity-90 transition-opacity"
            >
              <span className="material-symbols-outlined text-[16px]">vital_signs</span>
              Confirm ingredients and run audit
              <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
            </button>
          </div>
        </div>
      </div>

    </div>
  );
};
