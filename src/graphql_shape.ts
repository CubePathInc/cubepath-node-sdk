/**
 * Helpers that turn a GraphQL answer into the shape the REST routes had, so the methods that
 * moved to GraphQL keep returning the same objects.
 */

/** Unix seconds to the RFC 3339 form of the REST routes: 2026-12-01T09:59:30Z. */
export function isoSeconds(ts: number): string {
  return new Date(ts * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/** Unix seconds to "YYYY-MM-DD HH:MM:SS" (UTC), the timestamp of the metric series. */
export function sqlSeconds(ts: number): string {
  return new Date(ts * 1000).toISOString().slice(0, 19).replace('T', ' ');
}

/** Unix seconds to "YYYY-MM-DDTHH:MM:SS" (UTC, no offset), the period bounds of the usage report. */
export function naiveSeconds(ts: number): string {
  return new Date(ts * 1000).toISOString().slice(0, 19);
}

/** Unix milliseconds to RFC 3339 with milliseconds: 2026-12-01T09:39:50.000Z. */
export function isoMillis(ms: number): string {
  return new Date(ms).toISOString();
}

/** Unix milliseconds to "YYYY-MM-DDTHH:MM:SS.mmm" (UTC, no offset). */
export function naiveMillis(ms: number): string {
  return new Date(ms).toISOString().slice(0, 23);
}

/** Unix microseconds to the Python isoformat of the capture logs: 2026-12-01T09:41:02.123456+00:00. */
export function isoMicros(us: number): string {
  const seconds = Math.floor(us / 1_000_000);
  const micros = us - seconds * 1_000_000;
  const base = new Date(seconds * 1000).toISOString().slice(0, 19);
  return `${base}.${String(micros).padStart(6, '0')}+00:00`;
}

/** Any ISO 8601 time to Unix seconds. Throws on a time it cannot read. */
export function toUnixSeconds(value: string): number {
  const ms = Date.parse(/(Z|[+-]\d{2}:?\d{2})$/i.test(value) ? value : `${value}Z`);
  if (Number.isNaN(ms)) throw new Error(`Invalid time: ${value}`);
  return Math.floor(ms / 1000);
}

/** Seconds to the isoformat with offset of the capture routes: 2026-12-01T09:00:00+00:00. */
export function isoOffsetSeconds(ts: number): string {
  return new Date(ts * 1000).toISOString().slice(0, 19) + '+00:00';
}

/** camelCase (and the Nxx status classes) to snake_case: error4xxRate -> error_4xx_rate, classARequests -> class_a_requests. */
export function snakeKey(key: string): string {
  return key.replace(/([a-z])(\dxx)/g, '$1_$2').replace(/([A-Z])/g, (c) => `_${c.toLowerCase()}`);
}

/** snake_case to camelCase: include_protocols -> includeProtocols. */
export function camelKey(key: string): string {
  return key.replace(/_([a-z0-9])/g, (_m, c: string) => c.toUpperCase());
}

/** The object with every key renamed, one level deep. */
export function mapKeys(obj: Record<string, unknown>, fn: (key: string) => string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) out[fn(k)] = v;
  return out;
}

/** The object without the keys whose value is undefined, so it serializes as the variables it means. */
export function defined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) if (v !== undefined) out[k] = v;
  return out as T;
}

/**
 * Round to a number of decimals the way Python's round, which the REST routes used, does: the exact value of the
 * double goes to the nearest decimal, and a tie (only when the double is exactly halfway, as 0.125) to the even
 * last digit. So 1.005 (1.00499999999999989...) is 1 and 0.125 is 0.12; Math.round((value + EPSILON) * 10^digits)
 * gives 1.01 and 0.13.
 */
export function round(value: number, digits: number): number {
  if (!Number.isFinite(value) || Math.abs(value) >= 1e21) return value;
  // toFixed rounds the exact value, a tie away from zero. A tie is a double with digits + 1 decimals, the last a 5:
  // value * 2^(digits + 1) is an odd integer (both products are exact).
  const tie = Number.isInteger(value * 2 ** (digits + 1)) && !Number.isInteger(value * 2 ** digits);
  if (tie) {
    const towardZero = value.toFixed(digits + 1).slice(0, -1).replace(/\.$/, '');
    if (Number(towardZero.slice(-1)) % 2 === 0) return Number(towardZero);
  }
  return Number(value.toFixed(digits));
}
