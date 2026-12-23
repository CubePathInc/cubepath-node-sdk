export class CubePathError extends Error {
  public readonly statusCode: number;
  public readonly detail?: string;
  /** Seconds the API asked to wait (Retry-After header), when sent. */
  public readonly retryAfter?: number;
  /** GraphQL only: extensions.reason of the error (range, window, visitor_permission, budget...). */
  public readonly reason?: string;
  /** GraphQL only: extensions.code of the error (BAD_USER_INPUT, FORBIDDEN, RATE_LIMITED...). */
  public readonly code?: string;

  constructor(
    statusCode: number,
    message: string,
    detail?: string,
    retryAfter?: number,
    reason?: string,
    code?: string,
  ) {
    super(message);
    this.name = 'CubePathError';
    this.statusCode = statusCode;
    this.detail = detail;
    this.retryAfter = retryAfter;
    this.reason = reason;
    this.code = code;
  }

  static isNotFound(err: unknown): boolean {
    return err instanceof CubePathError && err.statusCode === 404;
  }

  /** A 403. With a token limited to projects, every route of the organization answers 403. */
  static isForbidden(err: unknown): boolean {
    return err instanceof CubePathError && err.statusCode === 403;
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
