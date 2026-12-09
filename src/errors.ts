export class CubePathError extends Error {
  public readonly statusCode: number;
  public readonly detail?: string;
  /** Seconds the API asked to wait (Retry-After header), when sent. */
  public readonly retryAfter?: number;

  constructor(statusCode: number, message: string, detail?: string, retryAfter?: number) {
    super(message);
    this.name = 'CubePathError';
    this.statusCode = statusCode;
    this.detail = detail;
    this.retryAfter = retryAfter;
  }

  static isNotFound(err: unknown): boolean {
    return err instanceof CubePathError && err.statusCode === 404;
  }

  static isConflict(err: unknown): boolean {
    return err instanceof CubePathError && err.statusCode === 409;
  }

  static isRateLimited(err: unknown): boolean {
    return err instanceof CubePathError && err.statusCode === 429;
  }

  static isBadRequest(err: unknown): boolean {
    return err instanceof CubePathError && err.statusCode === 400;
  }

  static isServerError(err: unknown): boolean {
    return err instanceof CubePathError && err.statusCode >= 500;
  }
}
