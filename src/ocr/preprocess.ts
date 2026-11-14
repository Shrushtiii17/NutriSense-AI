import { UnreadableImageError } from './errors';

export interface PreprocessOptions {
  /** Maximum pixel dimension (width or height). Default: 2000 */
  maxDimension?: number;
  /** Contrast adjustment boost (-100 to 100). Default: 35 */
  contrastBoost?: number;
  /** Whether to apply binarization thresholding. Default: false */
  threshold?: boolean;
  /** Manual threshold level (0-255). If omitted and threshold=true, Otsu's method is used. */
  thresholdLevel?: number;
}

export interface PreprocessResult {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
}

export type ImageSource =
  | HTMLImageElement
  | HTMLCanvasElement
  | Blob
  | File
  | string;

/**
 * Loads an arbitrary image source into a valid HTMLImageElement or HTMLCanvasElement.
 */
export async function resolveImageElement(
  source: ImageSource
): Promise<HTMLImageElement | HTMLCanvasElement> {
  if (typeof HTMLCanvasElement !== 'undefined' && source instanceof HTMLCanvasElement) {
    if (source.width <= 0 || source.height <= 0) {
      throw new UnreadableImageError('Canvas source has zero or negative dimensions.');
    }
    return source;
  }

  if (typeof HTMLImageElement !== 'undefined' && source instanceof HTMLImageElement) {
    if (source.complete && source.naturalWidth > 0 && source.naturalHeight > 0) {
      return source;
    }
    return new Promise((resolve, reject) => {
      source.onload = () => {
        if (source.naturalWidth <= 0 || source.naturalHeight <= 0) {
          reject(new UnreadableImageError('Loaded HTMLImageElement has invalid dimensions.'));
        } else {
          resolve(source);
        }
      };
      source.onerror = (evt) => {
        reject(new UnreadableImageError('Failed to load HTMLImageElement source.', { cause: evt }));
      };
    });
  }

  let objectUrl: string | null = null;
  let srcUrl: string;

  if (typeof Blob !== 'undefined' && source instanceof Blob) {
    if (source.size === 0) {
      throw new UnreadableImageError('Provided Blob/File is empty (0 bytes).');
    }
    objectUrl = URL.createObjectURL(source);
    srcUrl = objectUrl;
  } else if (typeof source === 'string') {
    if (!source.trim()) {
      throw new UnreadableImageError('Image URL/string is empty.');
    }
    srcUrl = source;
  } else {
    throw new UnreadableImageError('Unsupported image source type.');
  }

  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
      if (img.naturalWidth <= 0 || img.naturalHeight <= 0) {
        reject(new UnreadableImageError('Decoded image has invalid dimensions (0x0).'));
        return;
      }
      resolve(img);
    };

    img.onerror = (err) => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
      reject(
        new UnreadableImageError('Failed to decode image from source URI.', {
          cause: err,
        })
      );
    };

    img.src = srcUrl;
  });
}

/**
 * Calculates Otsu's threshold from a grayscale histogram.
 */
export function calculateOtsuThreshold(grayData: Uint8ClampedArray): number {
  const histogram = new Int32Array(256);
  const totalPixels = grayData.length / 4;

  for (let i = 0; i < grayData.length; i += 4) {
    histogram[grayData[i]]++;
  }

  let sum = 0;
  for (let t = 0; t < 256; t++) {
    sum += t * histogram[t];
  }

  let sumB = 0;
  let weightB = 0;
  let maxVariance = 0;
  let optimalThreshold = 128;

  for (let t = 0; t < 256; t++) {
    weightB += histogram[t];
    if (weightB === 0) continue;

    const weightF = totalPixels - weightB;
    if (weightF === 0) break;

    sumB += t * histogram[t];
    const meanB = sumB / weightB;
    const meanF = (sum - sumB) / weightF;

    const betweenVariance = weightB * weightF * (meanB - meanF) * (meanB - meanF);
    if (betweenVariance > maxVariance) {
      maxVariance = betweenVariance;
      optimalThreshold = t;
    }
  }

  return optimalThreshold;
}

/**
 * Preprocesses an image on an HTML5 canvas:
 * 1. Downscales very large images maintaining aspect ratio.
 * 2. Converts pixels to grayscale.
 * 3. Boosts contrast.
 * 4. Applies optional binarization threshold (Otsu or custom level).
 */
export async function preprocessImage(
  source: ImageSource,
  options: PreprocessOptions = {}
): Promise<PreprocessResult> {
  const element = await resolveImageElement(source);

  const rawWidth =
    element instanceof HTMLCanvasElement ? element.width : element.naturalWidth;
  const rawHeight =
    element instanceof HTMLCanvasElement ? element.height : element.naturalHeight;

  if (rawWidth <= 0 || rawHeight <= 0) {
    throw new UnreadableImageError('Image has invalid dimensions (0x0).');
  }

  // 1. Downscale large images
  const maxDim = options.maxDimension ?? 2000;
  let targetWidth = rawWidth;
  let targetHeight = rawHeight;

  if (targetWidth > maxDim || targetHeight > maxDim) {
    if (targetWidth >= targetHeight) {
      targetHeight = Math.max(1, Math.round((targetHeight * maxDim) / targetWidth));
      targetWidth = maxDim;
    } else {
      targetWidth = Math.max(1, Math.round((targetWidth * maxDim) / targetHeight));
      targetHeight = maxDim;
    }
  }

  if (typeof document === 'undefined') {
    throw new UnreadableImageError('DOM document is not available for canvas rendering.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new UnreadableImageError('Failed to acquire 2D canvas context.');
  }

  ctx.drawImage(element, 0, 0, targetWidth, targetHeight);

  const imageData = ctx.getImageData(0, 0, targetWidth, targetHeight);
  const data = imageData.data;

  // 2. Grayscale & Contrast calculation
  const contrast = options.contrastBoost ?? 35;
  const clampedContrast = Math.max(-100, Math.min(100, contrast));
  const contrastFactor =
    (259 * (clampedContrast + 255)) / (255 * (259 - clampedContrast));

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    // Standard ITU-R BT.601 luma formula
    const gray = 0.299 * r + 0.587 * g + 0.114 * b;

    // Contrast boost
    const boosted = Math.min(255, Math.max(0, contrastFactor * (gray - 128) + 128));

    data[i] = boosted;
    data[i + 1] = boosted;
    data[i + 2] = boosted;
  }

  // 3. Optional thresholding / binarization
  if (options.threshold) {
    const thresholdCutoff =
      options.thresholdLevel !== undefined
        ? options.thresholdLevel
        : calculateOtsuThreshold(data);

    for (let i = 0; i < data.length; i += 4) {
      const val = data[i] >= thresholdCutoff ? 255 : 0;
      data[i] = val;
      data[i + 1] = val;
      data[i + 2] = val;
    }
  }

  ctx.putImageData(imageData, 0, 0);

  return {
    canvas,
    width: targetWidth,
    height: targetHeight,
  };
}

