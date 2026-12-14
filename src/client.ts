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
const SDK_VERSION = '0.19.0';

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
          const errBody = await response.json() as Record<string, string>;
          errMessage = errBody.message ?? errBody.detail ?? errMessage;
          errDetail = errBody.detail;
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
   * Run a query against POST /graphql and return its `data`. Metrics (baremetal, NAT
   * gateways...) are only served through GraphQL. A GraphQL error is thrown as a
   * CubePathError; NOT_FOUND maps to 404 so CubePathError.isNotFound keeps working.
   */
  async graphql<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
    const res = await this.request<{
      data?: T;
      errors?: Array<{ message: string; extensions?: { code?: string } }>;
    }>('POST', '/graphql', { query, variables });
    if (res?.errors?.length) {
      const codes = res.errors.map((e) => e.extensions?.code);
      const status = codes.includes('NOT_FOUND') ? 404 : codes.includes('FORBIDDEN') ? 403 : codes.includes('UNAUTHENTICATED') ? 401 : 400;
      const detail = res.errors.map((e) => e.message).join('; ');
      throw new CubePathError(status, 'GraphQL error', detail);
    }
    return res?.data as T;
  }
}
