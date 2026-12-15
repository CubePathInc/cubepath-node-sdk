/**
 * Parity with answers of the live API: for each call recorded in src/__fixtures__/live, the method given the GraphQL
 * answer returns what the REST route answered for the same window, less `domain` and the `from`/`to` of the series, and
 * `retention_days` and `visitor_data_visible` of the security analytics (the README section "GraphQL" lists them as not
 * given back).
 */
import * as fs from 'fs';
import * as path from 'path';
import { CubePath } from './index';
import { round } from './graphql_shape';

const ROOT = path.join(__dirname, '__fixtures__', 'live');
const ZONE = '3f0c9b1e-5a6d-4c7e-9f21-0a1b2c3d4e5f';
const NOT_GIVEN_BACK = ['domain', 'from', 'to'];

const read = (id: string, file: string) => JSON.parse(fs.readFileSync(path.join(ROOT, id, file), 'utf8'));

type Call = { url: string; body: any };

function answer(...bodies: unknown[]): Call[] {
  const calls: Call[] = [];
  global.fetch = jest.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    if (!u.endsWith('/graphql')) throw new Error(`unexpected REST call ${init?.method} ${u}`);
    calls.push({ url: u, body: JSON.parse(String(init?.body)) });
    return new Response(JSON.stringify(bodies[Math.min(calls.length - 1, bodies.length - 1)]), { status: 200 });
  }) as unknown as typeof fetch;
  return calls;
}

const client = () => new CubePath({ apiKey: 'tok', baseURL: 'https://api.test', rateLimit: 1000, maxRetries: 0 });

describe('live answers of 2026-12-15', () => {
  afterEach(() => jest.restoreAllMocks());

  for (const id of ['cdn-metrics-cache', 'cdn-metrics-latency', 'cdn-metrics-latency-timeseries']) {
    it(`${id}: the REST answer`, async () => {
      const req = read(id, 'request.json');
      const calls = answer(read(id, 'graphql.response.json'));
      const type = String(req.path).split('/').pop() as any;
      const out = await client().cdn.getMetrics(ZONE, type, req.query);

      const rest = read(id, 'rest.response.json');
      for (const key of NOT_GIVEN_BACK) delete rest[key];
      expect(out).toEqual(rest);
      expect(calls).toHaveLength(1);
      expect(calls[0].body.variables).toMatchObject({ zoneUuid: ZONE, minutes: req.query.minutes });
    });
  }
});

describe('security analytics labels of 2026-12-15', () => {
  afterEach(() => jest.restoreAllMocks());

  // REST labelled the rows by rule with the managed protections (attack_live is "Under attack", bf_js "Bot protection:
  // browser signals"...) where the SDK gave the key; the service now gives that label as displayLabel.
  for (const [id, by] of [
    ['cdn-security-analytics-rule', 'rule'],
    ['cdn-security-analytics-reason', 'reason'],
  ] as const) {
    it(`${id}: the REST answer, from one GraphQL request`, async () => {
      const req = read(id, 'request.json');
      const calls = answer(read(id, 'graphql.response.json'));
      const out = await client().cdn.securityAnalytics(ZONE, by, { minutes: req.query.minutes });

      const rest = read(id, 'rest.response.json');
      for (const key of ['domain', 'retention_days', 'visitor_data_visible']) delete rest[key];
      expect(out).toEqual(rest);
      expect(calls).toHaveLength(1);
      expect(calls[0].body.variables).toEqual({ zoneUuid: ZONE, minutes: req.query.minutes, by: by.toUpperCase(), limit: 20 });
      expect(calls[0].body.query).toContain('displayLabel');
    });
  }
});

describe('cache and latency as the REST routes count and round them', () => {
  afterEach(() => jest.restoreAllMocks());

  it('counts only HIT and MISS and gives a point only to the buckets that had one', async () => {
    answer({
      data: {
        cdnCache: [
          { ts: 60, cacheStatus: '', requests: 100, bytes: 1000 },
          { ts: 60, cacheStatus: 'CLUSTER', requests: 1, bytes: 75 },
          { ts: 120, cacheStatus: 'HIT', requests: 3, bytes: 30 },
          { ts: 120, cacheStatus: 'ALWAYS-ONLINE', requests: 5, bytes: 50 },
          { ts: 120, cacheStatus: 'MISS', requests: 1, bytes: 10 },
          { ts: 180, cacheStatus: 'EXPIRED', requests: 7, bytes: 70 },
        ],
      },
    });
    const out: any = await client().cdn.getMetrics('z1', 'cache');
    expect(out).toEqual({
      hits: 3,
      misses: 1,
      hit_rate: 75,
      hit_bytes: 30,
      miss_bytes: 10,
      byte_hit_rate: 75,
      data: [{ timestamp: '1970-01-01 00:02:00', hits: 3, misses: 1, hit_bytes: 30, miss_bytes: 10 }],
    });
  });

  it('divides before it multiplies, as REST does: hits / total * 100', async () => {
    // Python round(93 / 160 * 100, 2) is 58.13 (58.12500000000001) and round(23 / 160 * 100, 2) is 14.37
    // (14.374999999999998); hits * 100 / total is the exact tie 58.125 and 14.375, which round to 58.12 and 14.38.
    answer({
      data: {
        cdnCache: [
          { ts: 60, cacheStatus: 'HIT', requests: 93, bytes: 23 },
          { ts: 60, cacheStatus: 'MISS', requests: 67, bytes: 137 },
        ],
      },
    });
    const out: any = await client().cdn.getMetrics('z1', 'cache');
    expect(out).toMatchObject({ hits: 93, misses: 67, hit_rate: 58.13, hit_bytes: 23, miss_bytes: 137, byte_hit_rate: 14.37 });
  });

  it('gives zeros and no point when no request had a HIT or a MISS', async () => {
    answer({ data: { cdnCache: [{ ts: 60, cacheStatus: '', requests: 9, bytes: 90 }] } });
    const out: any = await client().cdn.getMetrics('z1', 'cache');
    expect(out).toEqual({ hits: 0, misses: 0, hit_rate: 0, hit_bytes: 0, miss_bytes: 0, byte_hit_rate: 0, data: [] });
  });

  it('rounds the latency percentiles to 2 decimals as Python does, ties to even', async () => {
    const stats = { samples: 3, p50: 1.005, p95: 0.125, p99: 2.675 };
    answer({ data: { cdnLatency: { total: stats, hit: stats, miss: stats } } }, { data: { cdnLatencySeries: [{ ts: 60, ...stats }] } });
    const cdn = client().cdn;
    const lat: any = await cdn.getMetrics('z1', 'latency');
    expect(lat.ttfb.total).toEqual({ samples: 3, p50_ms: 1, p95_ms: 0.12, p99_ms: 2.67 });
    const series: any = await cdn.getMetrics('z1', 'latency-timeseries');
    expect(series.data).toEqual([{ timestamp: '1970-01-01 00:01:00', samples: 3, p50_ms: 1, p95_ms: 0.12, p99_ms: 2.67 }]);
  });
});

describe('round', () => {
  // Expected values are those of Python's round(value, digits), the one the REST routes used.
  it.each([
    [1.005, 2, 1],
    [2.675, 2, 2.67],
    [0.125, 2, 0.12],
    [0.375, 2, 0.38],
    [0.625, 2, 0.62],
    [-0.125, 2, -0.12],
    [-0.375, 2, -0.38],
    [2.5, 0, 2],
    [3.5, 0, 4],
    [1.15, 1, 1.1],
    [1.25, 1, 1.2],
    [1.35, 1, 1.4],
    [12.345, 2, 12.35],
    [46.585, 2, 46.59],
    [26.512, 2, 26.51],
    [0.0005, 3, 0.001],
    [4.0005, 3, 4],
    [123456789.125, 2, 123456789.12],
    [1e22, 2, 1e22],
  ])('round(%p, %p) is %p', (value, digits, expected) => {
    expect(round(value, digits)).toBe(expected);
  });
});
