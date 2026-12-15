import { CubePathError } from './errors';
import { HttpClient } from './client';
import { CDNMetricsParams } from './types';
import { defined, isoMillis, isoSeconds, round, snakeKey, sqlSeconds } from './graphql_shape';

/**
 * CDN analytics over the public GraphQL API. Each metric of GET /cdn/zones/{zone}/metrics/{type}
 * is one root field; the adapters give back the object the REST route gave (snake_case, the
 * timestamps as text). `domain`, and `from`/`to` of the routes that do not return them from
 * GraphQL, are not in the answer: the caller knows the zone and what it asked for.
 */

type Row = Record<string, any>;

interface MetricContext {
  zone: string;
  minutes: number;
  interval: number;
  limit: number;
  compare: boolean;
}

interface MetricSpec {
  /** Name of the operation. */
  op: string;
  /** Root field. */
  field: string;
  /** Selection set of the field, as the contract fixtures spell it. */
  selection: string;
  /** Arguments after zoneUuid and minutes. */
  takes: Array<'interval' | 'limit'>;
  /** Whether the field takes a CdnFilter, and the REST filters the route ignored. */
  filter: boolean;
  omit?: Array<keyof CDNMetricsParams>;
  /** Keys that open the REST object. */
  head: Array<'zone_uuid' | 'period_minutes' | 'interval_seconds'>;
  defaultLimit?: number;
  build: (data: any, ctx: MetricContext) => Row;
}

const camelRow = (row: Row, rename: Record<string, string> = {}): Row => {
  const out: Row = {};
  for (const [k, v] of Object.entries(row)) out[rename[k] ?? snakeKey(k)] = v;
  return out;
};

const list = (rows: Row[], rename?: Record<string, string>): Row[] => rows.map((r) => camelRow(r, rename));

/** A series point: ts (Unix seconds) becomes the "YYYY-MM-DD HH:MM:SS" timestamp of REST. */
const points = (rows: Row[], rename?: Record<string, string>): Row[] =>
  rows.map((r) => {
    const { ts, ...rest } = r;
    return { timestamp: sqlSeconds(ts), ...camelRow(rest, rename) };
  });

const percent = (part: number, whole: number, digits: number): number => (whole > 0 ? round((part * 100) / whole, digits) : 0);

/** A time in ms; null when no attempt got an answer (0 ms would be a lie), as the REST route gave it. */
const ms = (value: number, answered: number): number | null => (answered ? round(value, 2) : null);

/** `2026-12-01T09:39:50Z`: the last time a server was seen, null when never (0 ms), as the REST route gave it. */
const lastSeen = (lastSeenMs: number | null | undefined): string | null =>
  lastSeenMs ? new Date(lastSeenMs).toISOString().replace(/\.\d{3}Z$/, 'Z') : null;

/** Samples and the three percentiles in ms, to 2 decimals; null with no sample (0 ms would be a lie), as the REST route gave them. */
const percentiles = (p: Row): Row => {
  const empty = !p.samples;
  return {
    samples: p.samples,
    p50_ms: empty ? null : round(p.p50, 2),
    p95_ms: empty ? null : round(p.p95, 2),
    p99_ms: empty ? null : round(p.p99, 2),
  };
};

const SPECS: Record<string, MetricSpec> = {
  summary: {
    op: 'CdnMetricsSummary',
    field: 'cdnSummary',
    selection: `totalRequests totalBandwidth cacheHitRate errorRate cacheHits cacheMisses cacheHitBytes cacheMissBytes
    cacheByteHitRate error4xxRate error5xxRate from to`,
    takes: [],
    filter: true,
    head: ['zone_uuid', 'period_minutes'],
    build: (d, ctx) => {
      const { from, to, previous, delta, ...rest } = d;
      return {
        from: isoSeconds(from),
        to: isoSeconds(to),
        ...camelRow(rest),
        previous: ctx.compare && previous ? { ...camelRow(previous), from: isoSeconds(previous.from), to: isoSeconds(previous.to) } : null,
        delta: ctx.compare && delta ? camelRow(delta) : null,
      };
    },
  },
  requests: {
    op: 'CdnMetricsRequests',
    field: 'cdnRequests',
    selection: 'ts value',
    takes: ['interval'],
    filter: true,
    head: ['zone_uuid', 'period_minutes', 'interval_seconds'],
    build: (d) => ({ data: points(d) }),
  },
  bandwidth: {
    op: 'CdnMetricsBandwidthTime',
    field: 'cdnBandwidth',
    selection: 'ts value',
    takes: ['interval'],
    filter: true,
    head: ['zone_uuid', 'period_minutes', 'interval_seconds'],
    build: (d) => ({ group_by: 'time', data: points(d) }),
  },
  'bandwidth-region': {
    op: 'CdnMetricsBandwidthRegion',
    field: 'cdnBandwidthByRegion',
    selection: 'region bandwidth requests',
    takes: [],
    filter: true,
    head: ['zone_uuid', 'period_minutes'],
    build: (d) => ({ group_by: 'region', data: list(d) }),
  },
  cache: {
    op: 'CdnMetricsCache',
    field: 'cdnCache',
    selection: 'ts cacheStatus requests bytes',
    takes: ['interval'],
    filter: true,
    head: [],
    // As the REST route: only HIT and MISS count, the other statuses (none, CLUSTER, ALWAYS-ONLINE...) are left out,
    // and a bucket gets a point only when it had one of the two. The rates are hits / total * 100, in that order.
    build: (d) => {
      const byTs = new Map<number, Row>();
      let hits = 0;
      let misses = 0;
      let hitBytes = 0;
      let missBytes = 0;
      for (const r of d as Row[]) {
        if (r.cacheStatus !== 'HIT' && r.cacheStatus !== 'MISS') continue;
        const point = byTs.get(r.ts) ?? { timestamp: sqlSeconds(r.ts), hits: 0, misses: 0, hit_bytes: 0, miss_bytes: 0 };
        byTs.set(r.ts, point);
        if (r.cacheStatus === 'HIT') {
          point.hits += r.requests;
          point.hit_bytes += r.bytes;
          hits += r.requests;
          hitBytes += r.bytes;
        } else {
          point.misses += r.requests;
          point.miss_bytes += r.bytes;
          misses += r.requests;
          missBytes += r.bytes;
        }
      }
      const rate = (part: number, whole: number) => (whole > 0 ? round((part / whole) * 100, 2) : 0);
      return {
        hits,
        misses,
        hit_rate: rate(hits, hits + misses),
        hit_bytes: hitBytes,
        miss_bytes: missBytes,
        byte_hit_rate: rate(hitBytes, hitBytes + missBytes),
        data: [...byTs.entries()].sort((a, b) => a[0] - b[0]).map(([, p]) => p),
      };
    },
  },
  'status-codes': {
    op: 'CdnMetricsStatusCodes',
    field: 'cdnStatusCodes',
    selection: 'status2xx status3xx status4xx status5xx blocked',
    takes: [],
    filter: true,
    omit: ['status', 'status_range'],
    head: ['zone_uuid', 'period_minutes'],
    build: (d) => camelRow(d),
  },
  'status-series': {
    op: 'CdnMetricsStatusSeries',
    field: 'cdnStatusSeries',
    selection: 'ts status2xx status3xx status4xx status5xx blocked',
    takes: ['interval'],
    filter: true,
    omit: ['status', 'status_range'],
    head: ['zone_uuid', 'period_minutes', 'interval_seconds'],
    build: (d) => ({ data: points(d) }),
  },
  'top-urls': {
    op: 'CdnMetricsTopUrls',
    field: 'cdnTopUrls',
    selection: 'url requests bandwidth',
    takes: ['limit'],
    filter: true,
    head: ['zone_uuid', 'period_minutes'],
    build: (d) => ({ data: list(d) }),
  },
  'top-countries': {
    op: 'CdnMetricsTopCountries',
    field: 'cdnTopCountries',
    selection: 'country requests bandwidth',
    takes: ['limit'],
    filter: true,
    omit: ['country'],
    head: ['zone_uuid', 'period_minutes'],
    build: (d) => ({
      data: (d as Row[]).map((r) => ({
        country_code: r.country,
        // The REST handler answered the code in both keys.
        country_name: r.country,
        requests: r.requests,
        bandwidth: r.bandwidth,
      })),
    }),
  },
  'top-asn': {
    op: 'CdnMetricsTopAsn',
    field: 'cdnTopAsns',
    selection: 'asn organization requests bandwidth',
    takes: ['limit'],
    filter: true,
    omit: ['asn'],
    head: ['zone_uuid', 'period_minutes'],
    build: (d) => ({
      data: (d as Row[]).map((r) => ({
        asn: r.asn,
        asn_name: r.organization || `AS${r.asn}`,
        requests: r.requests,
        bandwidth: r.bandwidth,
      })),
    }),
  },
  'top-user-agents': {
    op: 'CdnMetricsTopUserAgents',
    field: 'cdnTopUserAgents',
    selection: 'userAgent requests',
    takes: ['limit'],
    filter: true,
    head: ['zone_uuid', 'period_minutes'],
    build: (d) => ({ data: list(d) }),
  },
  'top-ips': {
    op: 'CdnMetricsTopIps',
    field: 'cdnTopIps',
    selection: 'clientIp requests bandwidth blockedRequests country asn organization',
    takes: ['limit'],
    filter: true,
    head: ['zone_uuid', 'period_minutes'],
    build: (d) => ({
      data: list(d, { country: 'country_code', organization: 'asn_name' }),
    }),
  },
  'top-ja4': {
    op: 'CdnMetricsTopJa4',
    field: 'cdnTopJa4',
    selection: 'ja4 requests userAgent',
    takes: ['limit'],
    filter: true,
    head: ['zone_uuid', 'period_minutes'],
    build: (d) => ({ data: list(d, { userAgent: 'user_agent_sample' }) }),
  },
  'top-referers': {
    op: 'CdnMetricsTopReferers',
    field: 'cdnTopReferers',
    selection: 'referer requests bandwidth',
    takes: ['limit'],
    filter: true,
    head: ['zone_uuid', 'period_minutes'],
    build: (d) => ({ data: list(d, { referer: 'referer_host' }) }),
  },
  'top-cached-urls': {
    op: 'CdnMetricsTopCachedUrls',
    field: 'cdnTopCachedUrls',
    selection: 'url requests bandwidth totalRequests hitRate',
    takes: ['limit'],
    filter: true,
    omit: ['cache_status'],
    head: ['zone_uuid', 'period_minutes'],
    build: (d) => ({ data: list(d) }),
  },
  'top-uncached-urls': {
    op: 'CdnMetricsTopUncachedUrls',
    field: 'cdnTopUncachedUrls',
    selection: 'url requests bandwidth totalRequests hitRate',
    takes: ['limit'],
    filter: true,
    omit: ['cache_status'],
    head: ['zone_uuid', 'period_minutes'],
    build: (d) => ({ data: list(d) }),
  },
  blocked: {
    op: 'CdnMetricsBlocked',
    field: 'cdnBlocked',
    selection: 'reason requests',
    takes: [],
    filter: true,
    omit: ['status', 'status_range', 'cache_status'],
    head: ['zone_uuid', 'period_minutes'],
    build: (d) => ({ data: list(d) }),
  },
  pops: {
    op: 'CdnMetricsPops',
    field: 'cdnPops',
    selection: 'pop requests bandwidth cacheHitPct',
    takes: [],
    filter: true,
    head: ['zone_uuid', 'period_minutes'],
    build: (d) => ({ data: list(d) }),
  },
  'file-extensions': {
    op: 'CdnMetricsFileExtensions',
    field: 'cdnFileExtensions',
    selection: 'extension requests bandwidth',
    takes: ['limit'],
    filter: true,
    head: [],
    build: (d) => ({ data: list(d) }),
  },
  latency: {
    op: 'CdnMetricsLatency',
    field: 'cdnLatency',
    selection: 'total { samples p50 p95 p99 } hit { samples p50 p95 p99 } miss { samples p50 p95 p99 }',
    takes: [],
    filter: true,
    head: ['zone_uuid', 'period_minutes'],
    build: (d) => ({ ttfb: { total: percentiles(d.total), hit: percentiles(d.hit), miss: percentiles(d.miss) } }),
  },
  'latency-timeseries': {
    op: 'CdnMetricsLatencyTimeseries',
    field: 'cdnLatencySeries',
    selection: 'ts samples p50 p95 p99',
    takes: ['interval'],
    filter: true,
    head: ['zone_uuid', 'period_minutes', 'interval_seconds'],
    build: (d) => ({
      data: (d as Row[]).map((r) => ({ timestamp: sqlSeconds(r.ts), samples: r.samples, ...percentiles(r) })),
    }),
  },
  origin: {
    op: 'CdnMetricsOrigin',
    field: 'cdnOriginSummary',
    selection: `originRequests answered failed status2xx status3xx status4xx status5xx bytesRead p50Ms p95Ms p99Ms
    totalP95Ms edgeIncluded edgeRequests edgeBytes`,
    takes: [],
    filter: false,
    head: ['zone_uuid', 'period_minutes'],
    build: (d) => {
      const edge = d.edgeIncluded;
      return {
        origin_requests: d.originRequests,
        answered: d.answered,
        failed: d.failed,
        status_2xx: d.status2xx,
        status_3xx: d.status3xx,
        status_4xx: d.status4xx,
        status_5xx: d.status5xx,
        error_rate: percent(d.failed + d.status5xx, d.originRequests, 2),
        bytes_from_origin: d.bytesRead,
        response_time_p50_ms: ms(d.p50Ms, d.answered),
        response_time_p95_ms: ms(d.p95Ms, d.answered),
        response_time_p99_ms: ms(d.p99Ms, d.answered),
        total_time_p95_ms: ms(d.totalP95Ms, d.answered),
        edge_requests: edge ? d.edgeRequests : null,
        edge_bytes_sent: edge ? d.edgeBytes : null,
        offload_requests_pct: edge && d.edgeRequests > 0 ? round(Math.max(0, 100 - (d.originRequests * 100) / d.edgeRequests), 1) : null,
        offload_bytes_pct: edge && d.edgeBytes > 0 ? round(Math.max(0, 100 - (d.bytesRead * 100) / d.edgeBytes), 1) : null,
      };
    },
  },
  'origin-servers': {
    op: 'CdnMetricsOriginServers',
    field: 'cdnOriginServers',
    selection: 'server originRequests answered failed status4xx status5xx bytesRead p50Ms p95Ms totalP95Ms lastSeenMs',
    takes: ['limit'],
    filter: false,
    head: ['zone_uuid', 'period_minutes'],
    defaultLimit: 50,
    build: (d) => {
      const total = (d as Row[]).reduce((n, r) => n + r.originRequests, 0);
      return {
        data: (d as Row[]).map((r) => ({
          server: r.server,
          // Joined from the origins of the zone by the REST route; GraphQL does not carry them.
          origin_uuid: null,
          origin_name: null,
          enabled: null,
          is_backup: null,
          priority: null,
          weight: null,
          health_status: null,
          health_detail: null,
          health_changed_at: null,
          origin_requests: r.originRequests,
          share_pct: percent(r.originRequests, total, 1),
          failed: r.failed,
          status_4xx: r.status4xx,
          status_5xx: r.status5xx,
          error_rate: percent(r.failed + r.status5xx, r.originRequests, 2),
          bytes_from_origin: r.bytesRead,
          response_time_p50_ms: ms(r.p50Ms, r.answered),
          response_time_p95_ms: ms(r.p95Ms, r.answered),
          total_time_p95_ms: ms(r.totalP95Ms, r.answered),
          last_seen: lastSeen(r.lastSeenMs),
        })),
      };
    },
  },
  'origin-timeseries': {
    op: 'CdnMetricsOriginTimeseries',
    field: 'cdnOriginSeries',
    selection: 'ts originRequests answered failed status5xx p50Ms p95Ms p99Ms',
    takes: ['interval'],
    filter: false,
    head: ['zone_uuid', 'interval_seconds'],
    build: (d) => ({
      data: (d as Row[]).map((r) => ({
        timestamp: sqlSeconds(r.ts),
        origin_requests: r.originRequests,
        failed: r.failed,
        status_5xx: r.status5xx,
        response_time_p50_ms: ms(r.p50Ms, r.answered),
        response_time_p95_ms: ms(r.p95Ms, r.answered),
        response_time_p99_ms: ms(r.p99Ms, r.answered),
      })),
    }),
  },
};

/** The metric types getMetrics answers over GraphQL (the types of GET .../metrics/{type} the SDK has). */
export const GRAPHQL_METRIC_TYPES = Object.keys(SPECS).filter((k) => k !== 'bandwidth-region');

/** The REST filters of CDNMetricsParams as a CdnFilter; null when none is set. */
export function cdnFilter(params: CDNMetricsParams | undefined, omit: Array<keyof CDNMetricsParams> = []): Row | undefined {
  if (!params) return undefined;
  const use = <K extends keyof CDNMetricsParams>(key: K): CDNMetricsParams[K] => (omit.includes(key) ? undefined : params[key]);
  const csv = (v?: string) => (v ? v.split(',').map((s) => s.trim()).filter(Boolean) : []);
  const filter: Row = {};
  const countries = csv(use('country')).map((c) => c.toUpperCase());
  if (countries.length) filter.countries = countries;
  const asns = csv(use('asn')).map(Number);
  if (asns.length) filter.asns = asns;
  const statuses = csv(use('status')).map(Number);
  const range = use('status_range');
  if (statuses.length) {
    filter.statuses = statuses;
  } else if (range) {
    const m = /^([1-5])xx$/i.exec(range);
    if (m) filter.statusRange = { min: Number(m[1]) * 100, max: Number(m[1]) * 100 + 100 };
  }
  const cache = use('cache_status');
  if (cache) filter.cacheStatus = cache.toUpperCase();
  const device = use('device_type');
  if (device) filter.deviceType = device.toUpperCase();
  const prefix = use('path_prefix');
  if (prefix) filter.pathPrefix = prefix;
  return Object.keys(filter).length ? filter : undefined;
}

const VAR_TYPES: Record<string, string> = {
  interval: '$intervalSeconds: Int!',
  limit: '$limit: Int!',
};
const VAR_ARGS: Record<string, string> = {
  interval: 'intervalSeconds: $intervalSeconds',
  limit: 'limit: $limit',
};

/** The query and variables of one metric (exported for the contract tests). */
export function metricRequest(
  type: string,
  zoneUUID: string,
  params: (CDNMetricsParams & { compare?: 'previous_period' }) | undefined,
): { spec: MetricSpec; query: string; variables: Row; ctx: MetricContext } {
  let key = type;
  if (type === 'bandwidth') {
    const groupBy = params?.group_by ?? 'time';
    if (groupBy === 'region') key = 'bandwidth-region';
    else if (groupBy !== 'time') throw new CubePathError(400, 'Bad Request', `Unsupported group_by: ${groupBy}`);
  }
  const spec = SPECS[key];
  if (!spec) throw new CubePathError(400, 'Bad Request', `Unsupported metric type: ${type}`);

  const ctx: MetricContext = {
    zone: zoneUUID,
    minutes: params?.minutes || 60,
    interval: params?.interval_seconds || 60,
    limit: params?.limit || spec.defaultLimit || 20,
    compare: key === 'summary' && params?.compare === 'previous_period',
  };
  const filter = spec.filter ? cdnFilter(params, spec.omit) : undefined;

  const decls = ['$zoneUuid: ID!', '$minutes: Int!', ...spec.takes.map((t) => VAR_TYPES[t])];
  const args = ['zoneUuid: $zoneUuid', 'minutes: $minutes', ...spec.takes.map((t) => VAR_ARGS[t])];
  if (filter) {
    decls.push('$filter: CdnFilter');
    args.push('filter: $filter');
  }
  if (ctx.compare) {
    decls.push('$compare: CdnCompare');
    args.push('compare: $compare');
  }
  const selection = ctx.compare
    ? `${spec.selection}
    previous { from to totalRequests totalBandwidth cacheHitRate errorRate }
    delta { totalRequestsPct totalBandwidthPct cacheHitRatePp errorRatePp }`
    : spec.selection;
  const query = `query ${spec.op}(${decls.join(', ')}) {
  ${spec.field}(${args.join(', ')}) { ${selection} }
}`;
  const variables = defined({
    zoneUuid: zoneUUID,
    minutes: ctx.minutes,
    intervalSeconds: spec.takes.includes('interval') ? ctx.interval : undefined,
    limit: spec.takes.includes('limit') ? ctx.limit : undefined,
    filter,
    compare: ctx.compare ? 'PREVIOUS_PERIOD' : undefined,
  });
  return { spec, query, variables, ctx };
}

const WAF_QUERY = `query CdnMetricsWaf($zoneUuid: ID!, $minutes: Int!) {
  summary: cdnWafSummary(zoneUuid: $zoneUuid, minutes: $minutes) { evaluated flagged wouldBlock blocked skipped ruleset notes }
  rules: cdnWafRules(zoneUuid: $zoneUuid, minutes: $minutes, limit: 20) { ruleId category description hits }
  paths: cdnWafPaths(zoneUuid: $zoneUuid, minutes: $minutes, limit: 20) { path hits }
  countries: cdnWafCountries(zoneUuid: $zoneUuid, minutes: $minutes, limit: 20) { country hits }
}`;

const WAF_EVENTS_QUERY = `query CdnMetricsWafEvents($zoneUuid: ID!, $minutes: Int!, $limit: Int!, $minScore: Int!) {
  cdnWafEvents(zoneUuid: $zoneUuid, minutes: $minutes, limit: $limit, minScore: $minScore) {
    timestampMs host method path status country asn clientIp score wouldBlock ruleIds ruleset requestId pop
  }
}`;

/** metrics/waf: the summary and the top rules, paths and countries, from four fields in one request. */
async function wafMetrics(http: HttpClient, zoneUUID: string, params?: CDNMetricsParams): Promise<Record<string, unknown>> {
  const minutes = params?.minutes || 60;
  const data = await http.graphql<Row>(WAF_QUERY, { zoneUuid: zoneUUID, minutes });
  const s = data.summary;
  return {
    ruleset: s.ruleset !== '' ? s.ruleset : null,
    period_minutes: minutes,
    evaluated: s.evaluated,
    flagged: s.flagged,
    would_block: s.wouldBlock,
    blocked: s.blocked,
    skipped: s.skipped,
    top_rules: (data.rules ?? []).map((r: Row) => ({ rule_id: r.ruleId, category: r.category, description: r.description, hits: r.hits })),
    top_paths: (data.paths ?? []).map((r: Row) => ({ path: r.path, hits: r.hits })),
    top_countries: (data.countries ?? []).map((r: Row) => ({ country: r.country, hits: r.hits })),
    notes: s.notes,
  };
}

/** metrics/waf/events: the flagged requests; visitor_data_visible is false when the IPs came back null. */
async function wafEvents(http: HttpClient, zoneUUID: string, params?: CDNMetricsParams): Promise<Record<string, unknown>> {
  const data = await http.graphql<Row>(WAF_EVENTS_QUERY, {
    zoneUuid: zoneUUID,
    minutes: params?.minutes || 60,
    limit: params?.limit || 50,
    minScore: params?.min_score || 0,
  });
  const events: Row[] = data.cdnWafEvents ?? [];
  return {
    events: events.map((e) => ({
      timestamp: isoMillis(Number(e.timestampMs)),
      score: e.score,
      would_block: e.wouldBlock,
      rule_ids: e.ruleIds,
      ruleset: e.ruleset,
      host: e.host,
      method: e.method,
      path: e.path,
      status: e.status,
      country: e.country,
      asn: e.asn,
      client_ip: e.clientIp,
      request_id: e.requestId,
      pop: e.pop,
    })),
    visitor_data_visible: events.length === 0 || events.some((e) => e.clientIp !== null),
  };
}

/** GET /cdn/zones/{zone}/metrics/{type} over GraphQL: the same object, built from the field. */
export async function cdnMetrics(
  http: HttpClient,
  zoneUUID: string,
  type: string,
  params?: CDNMetricsParams & { compare?: 'previous_period' },
): Promise<Record<string, unknown>> {
  if (type === 'waf') return wafMetrics(http, zoneUUID, params);
  if (type === 'waf/events') return wafEvents(http, zoneUUID, params);
  const { spec, query, variables, ctx } = metricRequest(type, zoneUUID, params);
  const data = await http.graphql<Row>(query, variables);
  const head: Row = {};
  for (const h of spec.head) {
    head[h] = h === 'zone_uuid' ? ctx.zone : h === 'period_minutes' ? ctx.minutes : ctx.interval;
  }
  return { ...head, ...spec.build(data[spec.field], ctx) };
}
