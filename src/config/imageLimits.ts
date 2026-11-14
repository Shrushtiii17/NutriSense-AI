/**
 * imageLimits.ts
 *
 * Single source of truth for scan image dimensions and validation thresholds.
 */

/** Hard block when shorter side is under this resolution (in pixels) */
export const MIN_RESOLUTION_HARD_LIMIT = 200;

/** Recommended minimum resolution; between hard limit and this triggers a non-blocking warning */
export const MIN_RESOLUTION_RECOMMENDED = 800;

export const RESOLUTION_ERROR_MESSAGE =
  'This image is too small to read. Please use a clearer photo.';

export const RESOLUTION_WARNING_MESSAGE =
  'Low resolution, text may be misread. Use a closer, sharper photo for better results.';

export type ResolutionValidationStatus = 'ok' | 'warning' | 'error';

export interface ResolutionValidationResult {
  status: ResolutionValidationStatus;
  message: string | null;
  shorterSide?: number;
}

/**
 * Validates the image resolution by dimensions on its shorter side.
 */
export function evaluateResolution(shorterSide: number): ResolutionValidationResult {
  if (shorterSide < MIN_RESOLUTION_HARD_LIMIT) {
    return {
      status: 'error',
      message: RESOLUTION_ERROR_MESSAGE,
      shorterSide,
    };
  }

  if (shorterSide < MIN_RESOLUTION_RECOMMENDED) {
    return {
      status: 'warning',
      message: RESOLUTION_WARNING_MESSAGE,
      shorterSide,
    };
  }

  return {
    status: 'ok',
    message: null,
    shorterSide,
  };
}

