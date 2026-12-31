const statusByCode = {
  INVALID_URL: 400,
  NOT_A_PAGE: 422,
  CAPTURE_FAILED: 500,
  UNREACHABLE: 502,
  BROWSER_MISSING: 503,
  TIMEOUT: 504,
} as const;

export type CaptureErrorCode = keyof typeof statusByCode;

/** A failure whose message is safe and clear enough to show to the user. */
export class CaptureError extends Error {
  readonly code: CaptureErrorCode;

  constructor(code: CaptureErrorCode, message: string, cause?: unknown) {
    super(message, { cause });
    this.code = code;
  }

  get status() {
    return statusByCode[this.code];
  }
}
