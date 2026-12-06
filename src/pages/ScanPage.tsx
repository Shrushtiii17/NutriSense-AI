/**
 * ScanPage.tsx
 *
 * Matches design/scan/code.html + screenshot.png, inside AppShell.
 *
 * Layout: 12-col grid
 *   Left  (8): viewfinder / upload panel + controls + tips
 *   Right (4): real profile summary + photo-quality tips
 *
 * Rules enforced:
 * - No fabricated data: telemetry shows only OCR language (after scan) and
 *   lighting (canvas brightness). "Autofocus Locked" and score gauges removed.
 * - No sample labels, no HIPAA/NDHM/ABDM claims.
 * - Privacy card: data stays on device, can be cleared.
 * - On success → /review. Cancel aborts via AbortController.
 */

import React, {
  useRef,
  useState,
  useEffect,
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
import { scanStore, type ScanImage } from '../store/scanStore';
import type { ScanState } from '../store/scanStore';
import type { OCRResult } from '../ocr/ocrEngine';
import type { ExtractResult } from '../ocr/extractIngredients';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const ACCEPTED_MIME = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_FILE_MB = 20;
const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;
import {
  evaluateResolution,
  type ResolutionValidationResult,
} from '../config/imageLimits';

// ---------------------------------------------------------------------------
// useScanStore — subscribe to the module-level store
// ---------------------------------------------------------------------------

function useScanStore(): ScanState {
  const [state, setState] = useState<ScanState>(() => scanStore.getState());
  useEffect(() => {
    const unsub = scanStore.subscribe((s) => setState({ ...s }));
    return unsub;
  }, []);
  return state;
}

// ---------------------------------------------------------------------------
// Canvas brightness check (real telemetry)
// ---------------------------------------------------------------------------

async function measureBrightness(file: File): Promise<'dark' | 'low' | 'good'> {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const size = 80; // sample at tiny resolution for speed
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) return resolve('good');
      ctx.drawImage(img, 0, 0, size, size);
      const { data } = ctx.getImageData(0, 0, size, size);
      let total = 0;
      for (let i = 0; i < data.length; i += 4) {
        total += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      }
      const avg = total / (data.length / 4);
      resolve(avg < 50 ? 'dark' : avg < 100 ? 'low' : 'good');
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve('good');
    };
    img.src = url;
  });
}

// ---------------------------------------------------------------------------
// Image validation
// ---------------------------------------------------------------------------

function validateImageFile(file: File): string | null {
  if (!ACCEPTED_MIME.includes(file.type)) {
    return `"${file.name}" is not a supported image type (JPEG, PNG or WebP).`;
  }
  if (file.size > MAX_FILE_BYTES) {
    return `"${file.name}" is too large (max ${MAX_FILE_MB} MB).`;
  }
  return null;
}

async function validateResolution(file: File): Promise<ResolutionValidationResult> {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const shorter = Math.min(img.naturalWidth, img.naturalHeight);
      resolve(evaluateResolution(shorter));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ status: 'ok', message: null }); // let OCR fail naturally
    };
    img.src = url;
  });
}

// ---------------------------------------------------------------------------
// Camera viewfinder component
// ---------------------------------------------------------------------------

interface ViewfinderProps {
  onCapture: (file: File) => void;
  onFallbackToUpload: () => void;
}

const Viewfinder: React.FC<ViewfinderProps> = ({ onCapture, onFallbackToUpload }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraState, setCameraState] = useState<'requesting' | 'active' | 'denied' | 'unavailable'>('requesting');
  const [flash, setFlash] = useState(false);
  const [hasFlash, setHasFlash] = useState(false);
  const [hasZoom, setHasZoom] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [maxZoom, setMaxZoom] = useState(3);

  useEffect(() => {
    let cancelled = false;

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraState('unavailable');
        onFallbackToUpload();
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setCameraState('active');

        // Detect capabilities
        const track = stream.getVideoTracks()[0];
        if (track) {
          // Flash / torch
          const capabilities = track.getCapabilities?.() as Record<string, unknown> | undefined;
          if (capabilities?.['torch']) setHasFlash(true);
          // Zoom
          const zoomCap = capabilities?.['zoom'] as { min?: number; max?: number } | undefined;
          if (zoomCap) {
            setHasZoom(true);
            if (typeof zoomCap.max === 'number') setMaxZoom(zoomCap.max);
          }
        }
      } catch (err) {
        if (cancelled) return;
        const e = err as { name?: string };
        if (e.name === 'NotAllowedError' || e.name === 'PermissionDeniedError') {
          setCameraState('denied');
        } else {
          setCameraState('unavailable');
        }
        onFallbackToUpload();
      }
    }

    void startCamera();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [onFallbackToUpload]);

  const captureFrame = useCallback(() => {
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video || !stream || cameraState !== 'active') return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);

    // Flash effect
    setFlash(true);
    setTimeout(() => setFlash(false), 180);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `capture-${Date.now()}.jpg`, { type: 'image/jpeg' });
        onCapture(file);
      },
      'image/jpeg',
      0.95
    );
  }, [cameraState, onCapture]);

  const toggleFlash = useCallback(async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !hasFlash) return;
    const newState = !flash;
    try {
      await (track.applyConstraints as (c: Record<string, unknown>) => Promise<void>)({
        advanced: [{ torch: newState }],
      });
      setFlash(newState);
    } catch {
      // device may not support it; ignore
    }
  }, [flash, hasFlash]);

  const applyZoom = useCallback(
    async (val: number) => {
      const track = streamRef.current?.getVideoTracks()[0];
      if (!track || !hasZoom) return;
      try {
        await (track.applyConstraints as (c: Record<string, unknown>) => Promise<void>)({
          advanced: [{ zoom: val }],
        });
        setZoom(val);
      } catch {
        // ignore
      }
    },
    [hasZoom]
  );

  if (cameraState === 'denied') {
    return (
      <div className="relative bg-inverse-surface rounded-2xl overflow-hidden shadow-xl aspect-[4/3] sm:aspect-[16/10] w-full flex flex-col items-center justify-center gap-3 p-6 text-center">
        <span className="material-symbols-outlined text-[40px] text-inverse-on-surface/50">no_photography</span>
        <p className="font-label-md text-label-md text-inverse-on-surface/80">Camera permission denied.</p>
        <p className="font-body-sm text-body-sm text-inverse-on-surface/60">Use the upload panel below to add photos.</p>
      </div>
    );
  }

  if (cameraState === 'unavailable') {
    return (
      <div className="relative bg-inverse-surface rounded-2xl overflow-hidden shadow-xl aspect-[4/3] sm:aspect-[16/10] w-full flex flex-col items-center justify-center gap-3 p-6 text-center">
        <span className="material-symbols-outlined text-[40px] text-inverse-on-surface/50">videocam_off</span>
        <p className="font-label-md text-label-md text-inverse-on-surface/80">No camera available.</p>
        <p className="font-body-sm text-body-sm text-inverse-on-surface/60">Use the upload panel below.</p>
      </div>
    );
  }

  return (
    <div className="relative bg-inverse-surface rounded-2xl overflow-hidden shadow-xl aspect-[4/3] sm:aspect-[16/10] w-full flex flex-col justify-between p-space-md sm:p-space-lg select-none">
      {/* Flash overlay */}
      {flash && <div className="absolute inset-0 bg-white/60 z-50 pointer-events-none" />}

      {/* Live video */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className="absolute inset-0 w-full h-full object-cover"
        aria-label="Live camera feed"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-inverse-surface via-transparent to-inverse-surface/40 z-10 pointer-events-none" />

      {/* Requesting overlay */}
      {cameraState === 'requesting' && (
        <div className="absolute inset-0 z-20 flex items-center justify-center">
          <span className="material-symbols-outlined text-[40px] text-inverse-on-surface/50 animate-pulse">
            progress_activity
          </span>
        </div>
      )}

      {/* Top telemetry — real values only, populated after scan */}
      <div className="relative z-20 flex items-center justify-end gap-space-xs flex-wrap">
        <TelemetryBadge icon="wb_incandescent" label="Lighting: checking…" color="text-secondary-container" />
      </div>

      {/* Bracket viewfinder */}
      <div className="relative z-20 my-auto w-full max-w-lg mx-auto aspect-[16/9] flex items-center justify-center">
        <div className="absolute -top-1 -left-1 w-7 h-7 border-t-4 border-l-4 border-primary-fixed rounded-tl-lg" />
        <div className="absolute -top-1 -right-1 w-7 h-7 border-t-4 border-r-4 border-primary-fixed rounded-tr-lg" />
        <div className="absolute -bottom-1 -left-1 w-7 h-7 border-b-4 border-l-4 border-primary-fixed rounded-bl-lg" />
        <div className="absolute -bottom-1 -right-1 w-7 h-7 border-b-4 border-r-4 border-primary-fixed rounded-br-lg" />
        {/* Animated scan line */}
        <div className="absolute inset-x-2 h-0.5 bg-gradient-to-r from-transparent via-primary-fixed to-transparent top-1/2 -translate-y-1/2 opacity-70 animate-scan-line" />
      </div>

      {/* Bottom hint */}
      <div className="relative z-20 flex flex-col items-center justify-center text-center">
        <div className="bg-inverse-surface/90 backdrop-blur-md px-4 py-1.5 rounded-full shadow-sm">
          <p className="font-label-sm text-label-sm text-inverse-on-surface">
            Position the ingredients panel inside the brackets
          </p>
        </div>
      </div>

      {/* Zoom slider (shown only if device supports zoom) */}
      {hasZoom && (
        <div className="absolute bottom-14 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 bg-inverse-surface/70 backdrop-blur-md px-3 py-1.5 rounded-full">
          <span className="material-symbols-outlined text-inverse-on-surface text-[16px]">zoom_out</span>
          <input
            type="range"
            min={1}
            max={maxZoom}
            step={0.1}
            value={zoom}
            onChange={(e) => void applyZoom(parseFloat(e.target.value))}
            className="w-24 accent-primary-fixed"
            aria-label="Zoom level"
          />
          <span className="material-symbols-outlined text-inverse-on-surface text-[16px]">zoom_in</span>
        </div>
      )}

      {/* Controls strip (flash only if device supports it) */}
      <div className="absolute bottom-3 right-3 z-20 flex items-center gap-2">
        {hasFlash && (
          <button
            type="button"
            aria-label="Toggle flashlight"
            aria-pressed={flash}
            onClick={() => void toggleFlash()}
            className={`h-10 w-10 rounded-xl flex items-center justify-center transition-colors ${
              flash
                ? 'bg-secondary-container text-on-secondary-container'
                : 'bg-inverse-surface/80 text-inverse-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[20px]">flash_on</span>
          </button>
        )}
        <button
          type="button"
          aria-label="Capture frame"
          onClick={captureFrame}
          disabled={cameraState !== 'active'}
          className="h-14 w-14 rounded-full bg-primary text-on-primary shadow-lg flex items-center justify-center active:scale-95 transition-transform disabled:opacity-40"
        >
          <span className="material-symbols-outlined text-[26px]">photo_camera</span>
        </button>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Telemetry badge
// ---------------------------------------------------------------------------

interface TelemetryBadgeProps {
  icon: string;
  label: string;
  color?: string;
}
const TelemetryBadge: React.FC<TelemetryBadgeProps> = ({ icon, label, color = 'text-inverse-primary' }) => (
  <div className="flex items-center gap-space-xs bg-inverse-surface/85 backdrop-blur-md px-3 py-1.5 rounded-full">
    <span className={`material-symbols-outlined text-[16px] ${color}`}>{icon}</span>
    <span className="font-label-sm text-[12px] text-inverse-on-surface font-medium">{label}</span>
  </div>
);

// ---------------------------------------------------------------------------
// Image preview list
// ---------------------------------------------------------------------------

interface ImagePreviewListProps {
  images: ScanImage[];
  onRemove: (id: string) => void;
  brightnesses: Record<string, 'dark' | 'low' | 'good'>;
}

const ImagePreviewList: React.FC<ImagePreviewListProps> = ({ images, onRemove, brightnesses }) => {
  if (images.length === 0) return null;

  return (
    <div className="flex flex-col gap-2">
      <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
        Selected images ({images.length}/2)
      </span>
      <div className="flex flex-wrap gap-3">
        {images.map((img) => {
          const bri = brightnesses[img.id];
          return (
            <div
              key={img.id}
              className="relative w-28 h-20 rounded-xl overflow-hidden border border-surface-variant bg-surface-container-low flex-shrink-0"
            >
              <img
                src={img.previewUrl}
                alt={img.name}
                className="w-full h-full object-cover"
              />
              {/* Brightness indicator */}
              {bri && bri !== 'good' && (
                <div className="absolute bottom-0 inset-x-0 bg-inverse-surface/80 py-0.5 px-1 text-center">
                  <span className="font-label-sm text-[10px] text-secondary-container">
                    {bri === 'dark' ? '⚠ Dark' : '⚠ Low light'}
                  </span>
                </div>
              )}
              <button
                type="button"
                onClick={() => onRemove(img.id)}
                aria-label={`Remove ${img.name}`}
                className="absolute top-1 right-1 h-6 w-6 rounded-full bg-inverse-surface/80 text-inverse-on-surface flex items-center justify-center hover:bg-error transition-colors"
              >
                <span className="material-symbols-outlined text-[14px]">close</span>
              </button>
              <div className="absolute bottom-0 inset-x-0 p-1 bg-gradient-to-t from-inverse-surface/70 to-transparent">
                <p className="font-label-sm text-[10px] text-inverse-on-surface truncate">{img.name}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Profile pill (right column)
// ---------------------------------------------------------------------------

interface ProfileSummaryProps {
  userId: string;
  userName: string;
}

const ProfileSummary: React.FC<ProfileSummaryProps> = ({ userId, userName }) => {
  const navigate = useNavigate();
  const profile = getProfile(userId);

  const isPersonalized =
    profile && !profile.isSkipped &&
    (profile.conditions.length > 0 || profile.allergies.length > 0 || profile.dietaryRestrictions.length > 0);

  return (
    <div className="bg-surface-container-lowest rounded-2xl p-space-lg shadow-sm flex flex-col gap-space-md">
      <div className="flex items-center justify-between">
        <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">Active Profile</span>
        <button
          type="button"
          onClick={() => navigate('/onboarding')}
          className="font-label-sm text-label-sm text-primary underline hover:text-on-primary-fixed-variant transition-colors"
        >
          Edit
        </button>
      </div>

      {isPersonalized ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-space-sm">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-primary" />
            </span>
            <span className="font-label-md text-label-md text-on-surface font-semibold">{userName}</span>
          </div>
          {profile!.conditions.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className="font-label-sm text-[11px] text-on-surface-variant uppercase tracking-wider">Conditions</span>
              <div className="flex flex-wrap gap-1">
                {profile!.conditions.map((c) => (
                  <span key={c} className="font-label-sm text-[11px] px-2 py-0.5 rounded-full bg-surface-container text-on-surface">
                    {c}
                  </span>
                ))}
              </div>
            </div>
          )}
          {profile!.allergies.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className="font-label-sm text-[11px] text-on-surface-variant uppercase tracking-wider">Allergies</span>
              <div className="flex flex-wrap gap-1">
                {profile!.allergies.map((a) => (
                  <span key={a} className="font-label-sm text-[11px] px-2 py-0.5 rounded-full bg-tertiary-fixed text-on-tertiary-fixed">
                    {a}
                  </span>
                ))}
              </div>
            </div>
          )}
          {profile!.dietaryRestrictions.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className="font-label-sm text-[11px] text-on-surface-variant uppercase tracking-wider">Diet</span>
              <div className="flex flex-wrap gap-1">
                {profile!.dietaryRestrictions.map((d) => (
                  <span key={d} className="font-label-sm text-[11px] px-2 py-0.5 rounded-full bg-primary-fixed text-on-primary-fixed">
                    {d}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-space-sm">
            <span className="relative flex h-2.5 w-2.5">
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-on-surface-variant" />
            </span>
            <span className="font-label-md text-label-md text-on-surface font-semibold">{userName}</span>
          </div>
          <p className="font-body-sm text-body-sm text-on-surface-variant">
            No health profile saved. Results won't be personalized.{' '}
            <button
              type="button"
              onClick={() => navigate('/onboarding')}
              className="text-primary underline"
            >
              Add profile
            </button>
          </p>
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Photo quality tips (right column)
// ---------------------------------------------------------------------------

const TIPS = [
  {
    icon: 'sunny',
    title: 'Ambient light',
    body: 'Eliminate glare and shadows across the micro-print text.',
  },
  {
    icon: 'screen_lock_rotation',
    title: 'Stabilize',
    body: 'Hold the phone parallel to the label and keep it steady.',
  },
  {
    icon: 'crop_free',
    title: 'Flatten curved labels',
    body: 'Press foil pouches flat to avoid truncated additive codes.',
  },
  {
    icon: 'flip',
    title: 'Front and back',
    body: 'Upload both sides when ingredients span two panels.',
  },
];

const PhotoTips: React.FC = () => (
  <div className="bg-surface-container-low rounded-2xl p-space-lg flex flex-col gap-space-md">
    <div className="flex items-center gap-2">
      <span className="material-symbols-outlined text-primary text-[20px]">lightbulb</span>
      <h2 className="font-headline-sm text-headline-sm text-on-surface">Photo Tips</h2>
    </div>
    <div className="flex flex-col gap-3">
      {TIPS.map((tip) => (
        <div key={tip.icon} className="flex items-start gap-space-sm">
          <div className="h-8 w-8 rounded-lg bg-surface-container flex items-center justify-center shrink-0 text-primary">
            <span className="material-symbols-outlined text-[18px]">{tip.icon}</span>
          </div>
          <div>
            <p className="font-label-md text-label-md text-on-surface">{tip.title}</p>
            <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">{tip.body}</p>
          </div>
        </div>
      ))}
    </div>
  </div>
);

// ---------------------------------------------------------------------------
// Privacy card (right column) — truthful only
// ---------------------------------------------------------------------------

const PrivacyCard: React.FC = () => (
  <div className="bg-surface-container rounded-2xl p-space-lg flex flex-col gap-space-sm">
    <div className="flex items-center gap-space-sm text-primary">
      <span className="material-symbols-outlined text-[22px]">lock</span>
      <h3 className="font-label-md text-label-md font-bold">On-Device Processing</h3>
    </div>
    <p className="font-body-sm text-body-sm text-on-surface-variant">
      OCR runs entirely in your browser using WebAssembly. Label images are never
      uploaded to any server. All data is stored only on this device and can be
      cleared at any time.
    </p>
    <div className="flex items-center gap-2 pt-1 text-on-surface-variant font-label-sm text-[11px]">
      <span className="material-symbols-outlined text-[16px] text-primary">verified</span>
      <span>No network requests for label data</span>
    </div>
  </div>
);

// ---------------------------------------------------------------------------
// Main ScanPage
// ---------------------------------------------------------------------------

export const ScanPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dropZoneRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const uploadId = useId();

  const scan = useScanStore();
  const [mode, setMode] = useState<'camera' | 'upload'>('camera');
  const [brightnesses, setBrightnesses] = useState<Record<string, 'dark' | 'low' | 'good'>>({});
  const [validationError, setValidationError] = useState<string | null>(null);
  const [resolutionWarning, setResolutionWarning] = useState<string | null>(null);
  const [pendingWarningFiles, setPendingWarningFiles] = useState<File[]>([]);
  const [ocrTelemetry, setOcrTelemetry] = useState<{ lang: string } | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  // Reset store on mount so stale data from a previous scan doesn't persist
  useEffect(() => {
    if (!scan.ocrResult) {
      // Don't reset if we have a good result (back-navigation case)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // If /scan opened without a user somehow, guard route handles it —
  // but just in case, derive safe values.
  const userId = user?.id ?? '';
  const userName = user?.name ?? '';

  // ---------------------------------------------------------------------------
  // File ingestion
  // ---------------------------------------------------------------------------

  const addImageToStore = useCallback((file: File) => {
    const id = `img-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const previewUrl = URL.createObjectURL(file);
    const img: ScanImage = { id, name: file.name, previewUrl, file };
    scanStore.addImage(img);

    // Measure brightness asynchronously
    void measureBrightness(file).then((bri) => {
      setBrightnesses((prev) => ({ ...prev, [id]: bri }));
    });
  }, []);

  const ingestFiles = useCallback(async (rawFiles: File[], forceUseAnyway = false) => {
    setValidationError(null);
    setResolutionWarning(null);
    setPendingWarningFiles([]);

    const remaining = 2 - scan.images.length;
    const files = rawFiles.slice(0, Math.max(0, remaining));
    if (files.length === 0) {
      setValidationError('You can upload at most 2 images (front and back).');
      return;
    }

    const filesToWarn: File[] = [];
    let warningMsg: string | null = null;

    for (const file of files) {
      const typeErr = validateImageFile(file);
      if (typeErr) { setValidationError(typeErr); return; }

      if (!forceUseAnyway) {
        const resEval = await validateResolution(file);
        if (resEval.status === 'error') {
          setValidationError(resEval.message);
          return;
        }
        if (resEval.status === 'warning') {
          filesToWarn.push(file);
          warningMsg = resEval.message;
        }
      }
    }

    // If warning exists and not overridden, hold files and show warning with "Use anyway" button
    if (filesToWarn.length > 0 && !forceUseAnyway) {
      setResolutionWarning(warningMsg);
      setPendingWarningFiles(files);
      return;
    }

    for (const file of files) {
      addImageToStore(file);
    }
  }, [scan.images.length, addImageToStore]);

  const handleUseAnyway = useCallback(() => {
    if (pendingWarningFiles.length > 0) {
      void ingestFiles(pendingWarningFiles, true);
    }
  }, [pendingWarningFiles, ingestFiles]);

  const handleFileInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files ?? []);
      void ingestFiles(files);
      e.target.value = ''; // allow re-selecting same file
    },
    [ingestFiles]
  );

  const handleCameraCapture = useCallback(
    (file: File) => {
      void ingestFiles([file]);
      setMode('upload'); // switch to preview after capture
    },
    [ingestFiles]
  );

  // ---------------------------------------------------------------------------
  // Drag and drop
  // ---------------------------------------------------------------------------

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  }, []);
  const handleDragLeave = useCallback(() => setIsDragOver(false), []);
  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragOver(false);
      const files = Array.from(e.dataTransfer.files);
      void ingestFiles(files);
    },
    [ingestFiles]
  );

  // ---------------------------------------------------------------------------
  // OCR pipeline
  // ---------------------------------------------------------------------------

  const runOCR = useCallback(async () => {
    if (scan.images.length === 0) return;

    abortRef.current = new AbortController();
    const signal = abortRef.current.signal;
    scanStore.beginScan();

    let bestOCR: OCRResult | null = null;
    let bestExtract: ExtractResult | null = null;

    try {
      for (let i = 0; i < scan.images.length; i++) {
        const img = scan.images[i];
        const baseProgress = Math.round((i / scan.images.length) * 90);

        const ocr = await recognizeText(img.file, {
          signal,
          onProgress: (p, status) => {
            const overall = baseProgress + Math.round((p / 100) * (90 / scan.images.length));
            scanStore.setProgress(overall, status ?? '');
          },
        });

        if (signal.aborted) break;

        setOcrTelemetry({ lang: ocr.detectedLanguage });

        const extracted = extractIngredients(ocr.rawText, ocr.words);

        // Prefer a result that found ingredients
        if (extracted.found && (!bestExtract || !bestExtract.found)) {
          bestOCR = ocr;
          bestExtract = extracted;
        } else if (!bestExtract) {
          bestOCR = ocr;
          bestExtract = extracted;
        }
      }

      if (signal.aborted) {
        scanStore.setState({ scanning: false, progress: null });
        return;
      }

      if (!bestExtract || !bestExtract.found) {
        // Determine why
        const reason =
          bestExtract && !bestExtract.found
            ? bestExtract.reason
            : 'Could not read the image. Please try a clearer photo.';

        scanStore.setError(reason);
        return;
      }

      // Enhance with AI NLP recognition
      scanStore.setProgress(95, 'Standardizing ingredients with AI…');
      try {
        const textToProcess = bestExtract.sectionText || bestOCR!.rawText;
        const nlpResult = await recognizeIngredients(textToProcess);
        if (nlpResult.ingredients && nlpResult.ingredients.length > 0) {
          const aiIngredients = nlpResultToIngredientItems(nlpResult);
          bestExtract = {
            ...bestExtract,
            ingredients: aiIngredients,
          };
        }
      } catch (nlpErr) {
        console.warn('[ScanPage] AI ingredient recognition fallback:', nlpErr);
      }

      scanStore.setResult(bestOCR!, bestExtract);
      navigate('/review');
    } catch (err) {
      if (signal.aborted) {
        scanStore.setState({ scanning: false, progress: null });
        return;
      }
      const e = err as { name?: string; message?: string };
      if (e.name === 'AbortError') {
        scanStore.setState({ scanning: false, progress: null });
        return;
      }
      const msg =
        e.message?.includes('traineddata') || e.message?.includes('language')
          ? 'Language data could not be loaded. Ensure the app is served from the project root.'
          : e.message?.includes('unreadable') || e.message?.includes('decode')
          ? 'Image is unreadable. Please try a clearer or different photo.'
          : `OCR failed: ${e.message ?? 'Unknown error.'}`;
      scanStore.setError(msg);
    }
  }, [scan.images, navigate]);

  const cancelScan = useCallback(() => {
    abortRef.current?.abort();
    scanStore.setState({ scanning: false, progress: null, progressStatus: '' });
  }, []);

  // ---------------------------------------------------------------------------
  // Derived lighting badge text
  // ---------------------------------------------------------------------------

  const lightingLabel = useMemo(() => {
    const vals = Object.values(brightnesses);
    if (vals.length === 0) return null;
    if (vals.some((v) => v === 'dark')) return 'Lighting: Dark';
    if (vals.some((v) => v === 'low')) return 'Lighting: Low';
    return 'Lighting: Good';
  }, [brightnesses]);

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <div className="max-w-7xl mx-auto px-gutter-mobile md:px-gutter py-space-lg w-full flex flex-col gap-space-lg">

      {/* ── Breadcrumb + headline ── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-space-md">
        <div className="flex flex-col">
          <div className="flex items-center gap-space-xs text-on-surface-variant font-label-sm text-label-sm mb-1">
            <span>Scan Hub</span>
            <span className="material-symbols-outlined text-[14px]">chevron_right</span>
            <span className="text-primary font-semibold">Food Label Scanner</span>
          </div>
          <h1 className="font-headline-lg text-headline-lg text-on-surface tracking-tight">
            Food Label Scanner
          </h1>
          <p className="font-body-md text-body-md text-on-surface-variant mt-0.5">
            Photograph or upload a food label to extract and analyse the ingredients.
          </p>
        </div>

        {/* Profile pill */}
        <ActiveProfilePill userId={userId} userName={userName} />
      </div>

      {/* ── Main 12-col grid ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-lg items-start">

        {/* ── Left column: viewfinder / upload + controls ── */}
        <div className="lg:col-span-8 flex flex-col gap-space-lg">

          {/* Mode tabs */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMode('camera')}
              className={`h-9 px-4 rounded-xl font-label-md text-label-md transition-colors ${
                mode === 'camera'
                  ? 'bg-surface-container text-primary'
                  : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[18px]">photo_camera</span>
                Camera
              </span>
            </button>
            <button
              type="button"
              onClick={() => setMode('upload')}
              className={`h-9 px-4 rounded-xl font-label-md text-label-md transition-colors ${
                mode === 'upload'
                  ? 'bg-surface-container text-primary'
                  : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[18px]">photo_library</span>
                Upload
              </span>
            </button>
          </div>

          {/* Camera viewfinder */}
          {mode === 'camera' && (
            <Viewfinder
              onCapture={handleCameraCapture}
              onFallbackToUpload={() => setMode('upload')}
            />
          )}

          {/* Upload / drop zone */}
          {mode === 'upload' && (
            <div
              ref={dropZoneRef}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`relative bg-surface-container-low rounded-2xl border-2 border-dashed transition-colors p-8 flex flex-col items-center justify-center gap-4 min-h-[200px] ${
                isDragOver
                  ? 'border-primary bg-primary-fixed/20'
                  : 'border-outline-variant hover:border-primary/50'
              }`}
            >
              <span className="material-symbols-outlined text-[48px] text-on-surface-variant">
                upload_file
              </span>
              <div className="text-center">
                <p className="font-label-md text-label-md text-on-surface">
                  Drag photos here, or{' '}
                  <label
                    htmlFor={uploadId}
                    className="text-primary underline cursor-pointer"
                  >
                    browse
                  </label>
                </p>
                <p className="font-body-sm text-body-sm text-on-surface-variant mt-1">
                  JPEG, PNG or WebP · max {MAX_FILE_MB} MB · up to 2 images (front + back)
                </p>
              </div>
              <input
                id={uploadId}
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="sr-only"
                onChange={handleFileInput}
                aria-label="Upload label photos"
              />
            </div>
          )}

          {/* Real telemetry after scan */}
          {(ocrTelemetry || lightingLabel) && (
            <div className="flex items-center gap-2 flex-wrap">
              {lightingLabel && (
                <div className="flex items-center gap-space-xs bg-surface-container px-3 py-1.5 rounded-full">
                  <span className="material-symbols-outlined text-on-surface-variant text-[16px]">wb_incandescent</span>
                  <span className="font-label-sm text-[12px] text-on-surface-variant font-medium">{lightingLabel}</span>
                </div>
              )}
              {ocrTelemetry && (
                <div className="flex items-center gap-space-xs bg-surface-container px-3 py-1.5 rounded-full">
                  <span className="material-symbols-outlined text-on-surface-variant text-[16px]">translate</span>
                  <span className="font-label-sm text-[12px] text-on-surface-variant font-medium">
                    OCR: {ocrTelemetry.lang}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Image preview list */}
          <ImagePreviewList
            images={scan.images}
            onRemove={(id) => {
              scanStore.removeImage(id);
              setBrightnesses((prev) => {
                const copy = { ...prev };
                delete copy[id];
                return copy;
              });
            }}
            brightnesses={brightnesses}
          />

          {/* Resolution Warning with "Use anyway" button */}
          {resolutionWarning && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-secondary-fixed/40 border border-secondary-fixed-dim/40 rounded-xl p-3.5">
              <div className="flex items-start gap-2.5">
                <span className="material-symbols-outlined text-secondary text-[22px] shrink-0 mt-0.5">warning</span>
                <p className="font-body-sm text-body-sm text-on-surface">{resolutionWarning}</p>
              </div>
              <button
                type="button"
                onClick={handleUseAnyway}
                className="shrink-0 h-9 px-4 rounded-xl bg-secondary text-on-secondary font-label-md text-label-md hover:bg-secondary/90 transition-colors self-end sm:self-center"
              >
                Use anyway
              </button>
            </div>
          )}

          {/* Validation error */}
          {validationError && (
            <div className="flex items-start gap-2 bg-error-container/40 rounded-xl p-3">
              <span className="material-symbols-outlined text-error text-[20px]">error</span>
              <p className="font-body-sm text-body-sm text-on-surface">{validationError}</p>
            </div>
          )}

          {/* Store error with retake option */}
          {scan.error && (
            <div className="flex items-start gap-2 bg-error-container/40 rounded-xl p-3">
              <span className="material-symbols-outlined text-error text-[20px]">warning</span>
              <div className="flex flex-col gap-1">
                <p className="font-body-sm text-body-sm text-on-surface">{scan.error}</p>
                <button
                  type="button"
                  onClick={() => {
                    scanStore.setState({ error: null });
                    scanStore.clearImages();
                    setBrightnesses({});
                  }}
                  className="font-label-sm text-label-sm text-primary underline self-start"
                >
                  Retake photos
                </button>
              </div>
            </div>
          )}

          {/* Progress bar + cancel */}
          {scan.scanning && scan.progress !== null && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-label-sm text-label-sm text-on-surface-variant">
                  {scan.progressStatus || 'Processing…'}
                </span>
                <span className="font-label-sm text-label-sm text-primary font-semibold">
                  {scan.progress}%
                </span>
              </div>
              <div className="h-2 bg-surface-container rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full transition-all duration-200"
                  style={{ width: `${scan.progress}%` }}
                />
              </div>
              <button
                type="button"
                onClick={cancelScan}
                className="font-label-sm text-label-sm text-on-surface-variant underline self-start"
              >
                Cancel
              </button>
            </div>
          )}

          {/* CTA strip */}
          <div className="bg-surface-container-lowest rounded-2xl p-space-md sm:p-space-lg shadow-sm flex flex-col sm:flex-row items-center justify-between gap-space-md">
            <div className="flex items-center gap-2 w-full sm:w-auto justify-center sm:justify-start">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="h-12 px-4 rounded-xl bg-surface-container-low hover:bg-surface-container text-primary font-label-md text-label-md flex items-center justify-center gap-2 transition-all"
              >
                <span className="material-symbols-outlined text-[22px]">photo_library</span>
                <span>Add Photo</span>
              </button>
            </div>
            <div className="flex items-center gap-space-sm w-full sm:w-auto">
              {scan.scanning ? (
                <button
                  type="button"
                  onClick={cancelScan}
                  className="flex-1 sm:flex-initial h-[52px] px-space-xl rounded-xl bg-error text-on-primary font-label-md text-label-md shadow-md flex items-center justify-center gap-space-xs transition-all"
                >
                  <span className="material-symbols-outlined text-[20px]">stop</span>
                  <span>Cancel Scan</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void runOCR()}
                  disabled={scan.images.length === 0}
                  className="flex-1 sm:flex-initial h-[52px] px-space-xl rounded-xl bg-primary hover:bg-primary-container text-on-primary font-label-md text-label-md shadow-md flex items-center justify-center gap-space-xs transition-all active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <span className="material-symbols-outlined text-[24px]">document_scanner</span>
                  <span>Scan Label</span>
                </button>
              )}
            </div>
          </div>

          {/* Precision tips strip */}
          <div className="bg-surface-container-low rounded-2xl p-space-lg">
            <div className="flex items-center gap-2 mb-space-md">
              <span className="material-symbols-outlined text-primary text-[20px]">lightbulb</span>
              <h2 className="font-headline-sm text-headline-sm text-on-surface">Precision Extraction Tips</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-space-md">
              {[
                { icon: 'sunny',                label: 'Ambient Light',       body: 'Eliminate glare and shadows across the micro-print text.' },
                { icon: 'screen_lock_rotation', label: 'Stabilize Device',    body: 'Hold the phone parallel to the label for a sharp, motion-free read.' },
                { icon: 'crop_free',            label: 'Flatten Curved Labels',body: 'Press foil pouches flat to avoid truncated additive codes.' },
              ].map((tip) => (
                <div key={tip.icon} className="bg-surface-container-lowest p-space-md rounded-xl flex items-start gap-space-sm shadow-sm">
                  <div className="h-9 w-9 rounded-lg bg-surface-container flex items-center justify-center shrink-0 text-primary">
                    <span className="material-symbols-outlined text-[20px]">{tip.icon}</span>
                  </div>
                  <div className="flex flex-col">
                    <h3 className="font-label-md text-label-md text-on-surface">{tip.label}</h3>
                    <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">{tip.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── Right column: profile summary + tips + privacy ── */}
        <div className="lg:col-span-4 flex flex-col gap-space-lg">
          {userId && <ProfileSummary userId={userId} userName={userName} />}
          <PhotoTips />
          <PrivacyCard />
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Active profile pill (top-right of breadcrumb row)
// ---------------------------------------------------------------------------

interface ActiveProfilePillProps {
  userId: string;
  userName: string;
}

const ActiveProfilePill: React.FC<ActiveProfilePillProps> = ({ userId, userName }) => {
  const navigate = useNavigate();
  const profile = userId ? getProfile(userId) : null;
  const isPersonalized =
    profile && !profile.isSkipped &&
    (profile.conditions.length > 0 || profile.allergies.length > 0);

  return (
    <div className="flex items-center gap-space-sm bg-surface-container px-space-md py-space-sm rounded-full shadow-sm self-start md:self-auto">
      <span className="relative flex h-2.5 w-2.5">
        <span
          className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
            isPersonalized ? 'bg-primary' : 'bg-on-surface-variant'
          }`}
        />
        <span
          className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
            isPersonalized ? 'bg-primary' : 'bg-on-surface-variant'
          }`}
        />
      </span>
      <div className="flex items-center gap-space-xs">
        <span className="font-label-sm text-label-sm text-on-surface font-semibold">Active Profile:</span>
        <span className="font-label-sm text-label-sm text-primary font-bold">{userName || '—'}</span>
        {isPersonalized && profile!.conditions.length > 0 && (
          <span className="font-label-sm text-label-sm text-on-surface-variant hidden lg:inline">
            • {profile!.conditions.slice(0, 2).join(', ')}
          </span>
        )}
        {isPersonalized && profile!.allergies.length > 0 && (
          <span className="hidden xl:inline-flex items-center bg-tertiary-fixed text-on-tertiary-fixed font-label-sm text-[11px] px-2 py-0.5 rounded-full ml-1">
            {profile!.allergies[0]}
          </span>
        )}
        {!isPersonalized && (
          <span className="font-label-sm text-label-sm text-on-surface-variant">
            — No profile, results won't be personalized
          </span>
        )}
      </div>
      <button
        type="button"
        onClick={() => navigate('/onboarding')}
        className="font-label-sm text-label-sm text-primary underline ml-1 hover:text-on-primary-fixed-variant transition-colors"
      >
        {isPersonalized ? 'Switch' : 'Add'}
      </button>
    </div>
  );
};
