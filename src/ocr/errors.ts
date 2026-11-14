export type OCRErrorCode =
  | 'UNREADABLE_IMAGE'
  | 'WORKER_FAILURE'
  | 'LANGUAGE_DATA_NOT_FOUND';

export abstract class BaseOCRError extends Error {
  abstract readonly code: OCRErrorCode;
  readonly cause?: unknown;

  constructor(message: string, options?: { cause?: unknown }) {
    super(message);
    if (options?.cause !== undefined) {
      this.cause = options.cause;
    }
  }
}

export class UnreadableImageError extends BaseOCRError {
  readonly code = 'UNREADABLE_IMAGE' as const;

  constructor(
    message = 'Image cannot be read, decoded, or has invalid dimensions.',
    options?: { cause?: unknown }
  ) {
    super(message, options);
    this.name = 'UnreadableImageError';
    Object.setPrototypeOf(this, UnreadableImageError.prototype);
  }
}

export class WorkerFailureError extends BaseOCRError {
  readonly code = 'WORKER_FAILURE' as const;

  constructor(
    message = 'OCR Web Worker encountered an unrecoverable failure during execution.',
    options?: { cause?: unknown }
  ) {
    super(message, options);
    this.name = 'WorkerFailureError';
    Object.setPrototypeOf(this, WorkerFailureError.prototype);
  }
}

export class LanguageDataNotFoundError extends BaseOCRError {
  readonly code = 'LANGUAGE_DATA_NOT_FOUND' as const;
  readonly language: string;
  readonly path?: string;

  constructor(
    language: string,
    message?: string,
    options?: { cause?: unknown; path?: string }
  ) {
    super(
      message ?? `Trained language data for "${language}" could not be located or loaded.`,
      options
    );
    this.name = 'LanguageDataNotFoundError';
    this.language = language;
    this.path = options?.path;
    Object.setPrototypeOf(this, LanguageDataNotFoundError.prototype);
  }
}

export type OCRError =
  | UnreadableImageError
  | WorkerFailureError
  | LanguageDataNotFoundError;
