import { ClientOptions } from './types';
import { CubePathError } from './errors';

const DEFAULT_BASE_URL = 'https://api.cubepath.com';
const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_RETRY_WAIT_MIN = 1000;
const DEFAULT_RETRY_WAIT_MAX = 30000;
// Longest Retry-After (ms) a 429 is retried for; a longer wait is thrown to the caller.
const MAX_RATE_LIMIT_WAIT = 30000;
const DEFAULT_RATE_LIMIT = 10;
const DEFAULT_TIMEOUT = 30000;
const SDK_VERSION = '0.25.0';
/** Sent on every request, REST and GraphQL, whatever User-Agent the caller sets. */
// Set by the API on every answer to a token limited to projects (any status).
const LIMITED_HEADER = 'X-CubePath-Limited';
export const CLIENT_HEADER = `cubepath-node-sdk/${SDK_VERSION}`;

/** HTTP status each GraphQL error code stands for: what the REST routes answered before. */
const GRAPHQL_STATUS: Record<string, number> = {
  BAD_USER_INPUT: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  RATE_LIMITED: 429,
  QUERY_TOO_COMPLEX: 400,
  INTERNAL_ERROR: 500,
  METRICS_UNAVAILABLE: 503,
};

export interface GraphQLError {
  message: string;
  path?: Array<string | number>;
  extensions?: { code?: string; reason?: string; retryAfterMs?: number; [key: string]: unknown };
}

/* eslint-disable no-control-regex */
const FORBIDDEN_PATH_CHARS = /[#\\\s\u0000-\u001f\u007f]/;
// An encoded space (%20) is a legitimate id character, so whitespace is only refused as typed.
const FORBIDDEN_DECODED_CHARS = /[#\\\u0000-\u001f\u007f]/;
/* eslint-enable no-control-regex */

function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/**
 * Refuses request paths that could reach another endpoint: no leading "/", "." or ".." segments
 * (also percent-encoded), or "#", backslash, whitespace and control characters (also encoded).
 * A query string after the first "?" is not checked.
 */
export function validatePath(path: string): void {
  const pathPart = path.split('?', 1)[0];
  if (!pathPart.startsWith('/')) {
    throw new Error(`invalid request path ${JSON.stringify(path)}: must start with '/'`);
  }
  for (const segment of pathPart.split('/')) {
    const decoded = safeDecode(segment);
    if (decoded === '.' || decoded === '..') {
      throw new Error(`invalid request path ${JSON.stringify(path)}: '.' and '..' segments are not allowed`);
    }
  }
  if (FORBIDDEN_PATH_CHARS.test(pathPart) || FORBIDDEN_DECODED_CHARS.test(safeDecode(pathPart))) {
    throw new Error(`invalid request path ${JSON.stringify(path)}: contains a forbidden character`);
  }
}

export class HttpClient {
  private readonly apiKey: string;
  private readonly baseURL: string;
  private readonly userAgent: string;
  private readonly maxRetries: number;
  private readonly retryWaitMin: number;
  private readonly retryWaitMax: number;
  private readonly timeout: number;

  private readonly rateLimitInterval: number;
  private lastRequestTime = 0;
  private limitedSeen = false;
  private requestQueue: Promise<void> = Promise.resolve();

  constructor(options: ClientOptions) {
    this.apiKey = options.apiKey;
    this.baseURL = (options.baseURL ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
    this.userAgent = options.userAgent ?? `cubepath-node-sdk/${SDK_VERSION}`;
    this.maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
    this.retryWaitMin = options.retryWaitMin ?? DEFAULT_RETRY_WAIT_MIN;
    this.retryWaitMax = options.retryWaitMax ?? DEFAULT_RETRY_WAIT_MAX;
    this.timeout = options.timeout ?? DEFAULT_TIMEOUT;
    this.rateLimitInterval = 1000 / (options.rateLimit ?? DEFAULT_RATE_LIMIT);
  }

  /**
   * True once an answer carried `X-CubePath-Limited`: the token is limited to projects. The API sends the header
   * on every answer to such a token (2xx, 4xx and 5xx). It is false before the first answer, and once true it
   * stays true for the life of the client. With a limited token a 404 also means "outside the projects of the
   * token", and a call that creates a resource needs an explicit project id (without one the API answers 400
   * `project.id_required`).
   */
  get limited(): boolean {
    return this.limitedSeen;
  }

  /** The 404 of a lookup the SDK does by listing `/projects/` (the API has no route for it). */
  notFound(what: string): CubePathError {
    const text = `${what} not found`;
    return new CubePathError(
      404,
      text,
      this.limitedSeen ? `${text} (or it is outside the projects this API token is limited to)` : text,
    );
  }

  private async throttle(): Promise<void> {
    this.requestQueue = this.requestQueue.then(async () => {
      const now = Date.now();
      const elapsed = now - this.lastRequestTime;
      if (elapsed < this.rateLimitInterval) {
        await new Promise((resolve) => setTimeout(resolve, this.rateLimitInterval - elapsed));
      }
      this.lastRequestTime = Date.now();
    });
    return this.requestQueue;
  }

  private calculateBackoff(attempt: number): number {
    const base = Math.min(this.retryWaitMin * Math.pow(2, attempt), this.retryWaitMax);
    const jitter = base * 0.5 * Math.random();
    return base + jitter;
  }

  async request<T>(
    method: string,
    path: string,
    body?: unknown,
    query?: Record<string, string>,
    opts?: { noRetry?: boolean; headers?: Record<string, string> },
  ): Promise<T> {
    validatePath(path);
    await this.throttle();
    const maxRetries = opts?.noRetry ? 0 : this.maxRetries;

    let url = `${this.baseURL}${path}`;
    if (query) {
      const params = new URLSearchParams(query);
      url += `?${params.toString()}`;
    }

    const headers: Record<string, string> = {
      'Authorization': `Bearer ${this.apiKey}`,
      'User-Agent': this.userAgent,
      'X-CubePath-Client': CLIENT_HEADER,
      'Accept': 'application/json',
      ...(opts?.headers ?? {}),
    };
    // A FormData body (file uploads) is sent as multipart: fetch sets its Content-Type.
    const isForm = body instanceof FormData;
    if (body !== undefined && !isForm) {
      headers['Content-Type'] = 'application/json';
    }

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), this.timeout);

      try {
        const response = await fetch(url, {
          method,
          headers,
          body: isForm ? (body as FormData) : body !== undefined ? JSON.stringify(body) : undefined,
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (response.headers.get(LIMITED_HEADER)) this.limitedSeen = true;

        if (response.ok) {
          const text = await response.text();
          if (!text) return undefined as T;
          return JSON.parse(text) as T;
        }

        const retryAfterHeader = Number.parseInt(response.headers.get('Retry-After') ?? '', 10);
        const retryAfter = response.status === 429 && retryAfterHeader > 0 ? retryAfterHeader : undefined;
        // A long Retry-After (a daily limit, say) is reported to the caller, not slept through.
        const tooLong = retryAfter !== undefined && retryAfter * 1000 > MAX_RATE_LIMIT_WAIT;
        const shouldRetry = (response.status === 429 || response.status >= 500) && attempt < maxRetries && !tooLong;
        if (shouldRetry) {
          const wait = retryAfter !== undefined ? retryAfter * 1000 : this.calculateBackoff(attempt);
          await new Promise((resolve) => setTimeout(resolve, wait));
          continue;
        }

        let errMessage = response.statusText;
        let errDetail: string | undefined;
        try {
          const errBody = await response.json() as Record<string, any>;
          const gqlError = Array.isArray(errBody.errors) ? errBody.errors[0] : undefined;
          errMessage = errBody.message ?? errBody.detail ?? gqlError?.message ?? errMessage;
          errDetail = errBody.detail ?? gqlError?.message;
        } catch {
          // use statusText
        }
        throw new CubePathError(response.status, errMessage, errDetail, response.status === 429 ? retryAfter : undefined);
      } catch (err) {
        clearTimeout(timeoutId);
        if (err instanceof CubePathError) throw err;

        if (attempt < maxRetries) {
          await new Promise((resolve) => setTimeout(resolve, this.calculateBackoff(attempt)));
          continue;
        }
        throw err;
      }
    }

    throw new Error('Max retries exceeded');
  }

  get<T>(path: string, query?: Record<string, string>): Promise<T> {
    return this.request<T>('GET', path, undefined, query);
  }

  post<T>(
    path: string,
    body?: unknown,
    query?: Record<string, string>,
    opts?: { noRetry?: boolean; headers?: Record<string, string> },
  ): Promise<T> {
    return this.request<T>('POST', path, body, query, opts);
  }

  put<T>(path: string, body?: unknown, query?: Record<string, string>): Promise<T> {
    return this.request<T>('PUT', path, body, query);
  }

  patch<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>('PATCH', path, body);
  }

  delete<T>(path: string, body?: unknown, query?: Record<string, string>): Promise<T> {
    return this.request<T>('DELETE', path, body, query);
  }

  /** POST a multipart form with one file field. `content` is the file body. */
  postFile<T>(
    path: string,
    field: string,
    content: string | Blob,
    filename: string,
    query?: Record<string, string>,
  ): Promise<T> {
    const form = new FormData();
    form.append(field, typeof content === 'string' ? new Blob([content], { type: 'text/plain' }) : content, filename);
    return this.request<T>('POST', path, form, query);
  }

  /**
   * Run a query against POST /graphql and return its `data`, with the same authentication,
   * headers and retries as every other request. A GraphQL error is thrown as a CubePathError
   * whose statusCode follows extensions.code (BAD_USER_INPUT 400, UNAUTHENTICATED 401,
   * FORBIDDEN 403, NOT_FOUND 404, RATE_LIMITED 429, METRICS_UNAVAILABLE 503, INTERNAL_ERROR
   * 500), so CubePathError.isNotFound and the other helpers keep working; `detail` is the
   * message of the error and `reason` its extensions.reason. A RATE_LIMITED answer is retried
   * after retryAfterMs like a 429 is, up to maxRetries, unless the wait is over 30 s.
   * `ignore` lets a caller drop the errors of fields it did not need (it sees each error and the
   * partial data); when every error is dropped the partial data is returned.
   */
  async graphql<T>(
    query: string,
    variables?: Record<string, unknown>,
    ignore?: (error: GraphQLError, data: T | undefined) => boolean,
  ): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      const res = await this.request<{ data?: T; errors?: GraphQLError[] }>('POST', '/graphql', { query, variables });
      const errors = ignore ? (res?.errors ?? []).filter((e) => !ignore(e, res?.data ?? undefined)) : res?.errors ?? [];
      if (!errors.length) return res?.data as T;

      const first = errors.find((e) => e.extensions?.code && GRAPHQL_STATUS[e.extensions.code]) ?? errors[0];
      const code = first.extensions?.code;
      const status = (code && GRAPHQL_STATUS[code]) || 400;
      const waitMs = status === 429 ? first.extensions?.retryAfterMs : undefined;
      if (status === 429 && attempt < this.maxRetries && (waitMs === undefined || waitMs <= MAX_RATE_LIMIT_WAIT)) {
        await new Promise((resolve) => setTimeout(resolve, waitMs ?? this.calculateBackoff(attempt)));
        continue;
      }
      const detail = errors.map((e) => e.message).join('; ');
      const retryAfter = status === 429 && waitMs !== undefined ? Math.max(1, Math.ceil(waitMs / 1000)) : undefined;
      throw new CubePathError(status, 'GraphQL error', detail, retryAfter, first.extensions?.reason, code);
    }
  }
}
