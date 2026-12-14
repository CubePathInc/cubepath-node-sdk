import { GraphQLError, HttpClient } from './client';
import { CubePathError } from './errors';
import {
  CDNSecurityAnalyticsParams,
  CDNSecurityBy,
  CDNSecurityTimelineParams,
  CDNSecurityTimelinePoint,
  CDNSecurityTopResponse,
  DDoSTrafficCapture,
  DDoSTrafficCaptureRequest,
  DDoSTrafficStats,
  DDoSTrafficStatsRequest,
  KubernetesMetrics,
  KubernetesMetricsTimeRange,
  ListObjectStorageEventDeliveriesParams,
  ManagedDatabaseMetrics,
  ManagedDatabaseMetricsParams,
  ObjectStorageEventDeliveries,
  ObjectStorageEventDelivery,
  ObjectStorageUsage,
  ObjectStorageUsageParams,
} from './types';
import {
  camelKey,
  defined,
  isoOffsetSeconds,
  isoMicros,
  isoSeconds,
  naiveMillis,
  naiveSeconds,
  round,
  snakeKey,
  toUnixSeconds,
} from './graphql_shape';

type Row = Record<string, any>;

// ── CDN security analytics ─────────────────────────────────────────────────

const MAX_SECURITY_BUCKETS = 1500;

/** The readable labels of the block reasons of the edge that have one (REASON_LABELS of the REST route). */
const SECURITY_REASON_LABELS: Record<string, string> = {
  rep_firehol: 'Listed by FireHOL level1',
  bot_js_score: 'Browser signals scored low',
  bot_ja4_mismatch: 'Browser fingerprint does not match its User-Agent',
  bot_no_score: 'No browser signals after several pages',
};

const MATCHER_RE = /^r([0-9a-f]{8}|[0-9a-f]{32})(_blk)?$/;

/** The four names the edge can give a rule: the short and the long base, each with and without `_blk`. */
export function ruleMatcherNames(ruleUUID: string): string[] {
  const clean = ruleUUID.replace(/-/g, '').toLowerCase();
  const bases = [`r${clean.slice(0, 8)}`, `r${clean}`];
  return [...bases, ...bases.map((b) => `${b}_blk`)];
}

/** Resolves the matcher of an event to the name of the rule the zone has now ('' when it is not one of them). */
function ruleLabeler(rules: Array<{ uuid: string; name: string }>): (key: string) => string {
  const byFull = new Map<string, string>();
  const byShort = new Map<string, string[]>();
  const seen = new Set<string>();
  for (const r of rules) {
    if (seen.has(r.uuid)) continue;
    seen.add(r.uuid);
    const clean = r.uuid.replace(/-/g, '').toLowerCase();
    byFull.set(clean, r.name);
    byShort.set(clean.slice(0, 8), [...(byShort.get(clean.slice(0, 8)) ?? []), r.name]);
  }
  return (key) => {
    const m = MATCHER_RE.exec(key);
    if (!m) return '';
    if (m[1].length === 32) return byFull.get(m[1]) ?? '';
    // Two rules that share the prefix are told apart by the long name; the short one is not a guess.
    const names = byShort.get(m[1]) ?? [];
    return names.length === 1 ? names[0] : '';
  };
}

/** The REST filters of the security analytics as a CdnSecurityTopFilter. */
function securityFilter(params?: CDNSecurityAnalyticsParams | CDNSecurityTimelineParams): Row | undefined {
  if (!params) return undefined;
  const filter: Row = {};
  if (params.action) filter.actions = [params.action];
  if (params.reason) filter.reason = params.reason;
  if (params.rule_uuid) filter.ruleNames = ruleMatcherNames(params.rule_uuid);
  return Object.keys(filter).length ? filter : undefined;
}

/** GET /cdn/zones/{zone}/security-analytics over GraphQL. */
export async function cdnSecurityAnalytics(
  http: HttpClient,
  zoneUUID: string,
  by: CDNSecurityBy,
  params?: CDNSecurityAnalyticsParams,
): Promise<CDNSecurityTopResponse> {
  const minutes = params?.minutes || 60;
  const filter = securityFilter(params);
  const decls = ['$zoneUuid: ID!', '$minutes: Int!', '$by: CdnSecurityTopBy!', '$limit: Int!'];
  const args = ['zoneUuid: $zoneUuid', 'minutes: $minutes', 'by: $by', 'limit: $limit'];
  if (filter) {
    decls.push('$filter: CdnSecurityTopFilter');
    args.push('filter: $filter');
  }
  const data = await http.graphql<{ cdnSecurityTop: Row[] }>(
    `query CdnSecurityAnalytics(${decls.join(', ')}) {
  cdnSecurityTop(${args.join(', ')}) {
    key label events blocked challenged monitored rateLimited
  }
}`,
    defined({ zoneUuid: zoneUUID, minutes, by: by.toUpperCase(), limit: params?.limit || 20, filter }),
  );
  // The ranking by rule shows the name of the rule of the zone, the one by reason a readable label.
  let ruleName: (key: string) => string = () => '';
  if (by === 'rule' && data.cdnSecurityTop.length) {
    const [rules, waf] = await Promise.all([
      http.get<Array<{ uuid: string; name: string }>>(`/cdn/zones/${zoneUUID}/rules`),
      http.get<Array<{ uuid: string; name: string }>>(`/cdn/zones/${zoneUUID}/waf-rules`),
    ]);
    ruleName = ruleLabeler([...(rules ?? []), ...(waf ?? [])]);
  }
  const label = (r: Row): string => {
    if (by === 'rule') return ruleName(r.key) || r.label;
    if (by === 'reason') return SECURITY_REASON_LABELS[r.key] ?? r.label;
    return r.label;
  };
  return {
    zone_uuid: zoneUUID,
    period_minutes: minutes,
    by,
    data: data.cdnSecurityTop.map((r) => ({
      key: r.key,
      label: label(r),
      events: r.events,
      blocked: r.blocked,
      challenged: r.challenged,
      monitored: r.monitored,
      rate_limited: r.rateLimited,
    })),
  } as CDNSecurityTopResponse;
}

/** GET /cdn/zones/{zone}/security-analytics/timeline over GraphQL. */
export async function cdnSecurityTimeline(
  http: HttpClient,
  zoneUUID: string,
  params?: CDNSecurityTimelineParams,
): Promise<CDNSecurityTimelinePoint[]> {
  const minutes = params?.minutes || 60;
  // The width REST picked: 300 s, or wider when the window would pass 1500 points.
  const bucket = params?.bucket || Math.max(300, Math.ceil((minutes * 60) / MAX_SECURITY_BUCKETS));
  const filter = securityFilter(params);
  const decls = ['$zoneUuid: ID!', '$minutes: Int!', '$bucketSeconds: Int!'];
  const args = ['zoneUuid: $zoneUuid', 'minutes: $minutes', 'bucketSeconds: $bucketSeconds'];
  if (filter) {
    decls.push('$filter: CdnSecurityTopFilter');
    args.push('filter: $filter');
  }
  const data = await http.graphql<{ cdnSecurityTimeline: Row[] }>(
    `query CdnSecurityTimeline(${decls.join(', ')}) {
  cdnSecurityTimeline(${args.join(', ')}) {
    ts blocked challenged monitored rateLimited
  }
}`,
    defined({ zoneUuid: zoneUUID, minutes, bucketSeconds: bucket, filter }),
  );
  return data.cdnSecurityTimeline.map((r) => ({
    ts: isoSeconds(r.ts),
    blocked: r.blocked,
    challenged: r.challenged,
    monitored: r.monitored,
    rate_limited: r.rateLimited,
  }));
}

// ── DDoS traffic capture ───────────────────────────────────────────────────

const DDOS_INTERVALS: Record<string, string> = { '10s': 'S10', '30s': 'S30', '1m': 'M1', '5m': 'M5', '15m': 'M15', '1h': 'H1' };
const DDOS_TIME_KEYS = new Set(['start_time', 'end_time']);
const DDOS_ENUM_LISTS = new Set([
  'include_protocols',
  'exclude_protocols',
  'include_actions',
  'exclude_actions',
  'include_tcp_flags',
  'exclude_tcp_flags',
]);

/** The snake_case body of the REST capture as the DdosCaptureFilter input. */
export function ddosCaptureFilter(req: DDoSTrafficCaptureRequest): Row {
  const filter: Row = {};
  for (const [key, value] of Object.entries(req)) {
    if (value === undefined || value === null) continue;
    if (DDOS_TIME_KEYS.has(key)) filter[camelKey(key)] = toUnixSeconds(value as string);
    else if (DDOS_ENUM_LISTS.has(key)) filter[camelKey(key)] = (value as string[]).map((v) => v.toUpperCase());
    else filter[camelKey(key)] = value;
  }
  return filter;
}

const CAPTURE_QUERY = `query DdosTrafficCapture($filter: DdosCaptureFilter!) {
  ddosTrafficCapture(filter: $filter) {
    tsUs node srcIp dstIp srcCountry srcPort dstPort protocol mitigationName isDrop packetLen ttl sampleRate
    tcpFlags icmpType icmpCode payloadLen payload
  }
}`;

/** POST /ddos-mitigation/traffic-capture over GraphQL. */
export async function ddosTrafficCapture(http: HttpClient, req: DDoSTrafficCaptureRequest): Promise<DDoSTrafficCapture> {
  const filter = ddosCaptureFilter(req);
  const data = await http.graphql<{ ddosTrafficCapture: Row[] }>(CAPTURE_QUERY, { filter });
  const logs = data.ddosTrafficCapture.map((p) => ({
    timestamp: isoMicros(p.tsUs),
    node: p.node,
    src_ip: p.srcIp,
    dst_ip: p.dstIp,
    src_port: p.srcPort,
    dst_port: p.dstPort,
    protocol: p.protocol,
    action: p.isDrop ? 'DROP' : 'PASS',
    mitigation_name: p.mitigationName,
    is_drop: p.isDrop,
    packet_len: p.packetLen,
    ttl: p.ttl,
    sample_rate: p.sampleRate,
    tcp_flags: p.tcpFlags,
    icmp_type: p.icmpType,
    icmp_code: p.icmpCode,
    src_country: p.srcCountry || null,
    payload_len: p.payloadLen,
    payload: p.payload,
  }));
  return {
    start_time: isoOffsetSeconds(filter.startTime),
    end_time: isoOffsetSeconds(filter.endTime),
    total_logs: logs.length,
    logs,
  } as DDoSTrafficCapture;
}

const STATS_QUERY = `query DdosTrafficStats($filter: DdosStatsFilter!) {
  ddosTrafficStats(filter: $filter) {
    intervalSeconds
    scrubber { ts passCount dropCount passBytes dropBytes }
    edge { ts totalCount totalBytes }
    buckets { ts passCount droppedCount totalCount passBytes droppedBytes totalBytes }
  }
}`;

/** POST /ddos-mitigation/traffic-capture/stats over GraphQL. */
export async function ddosTrafficStats(http: HttpClient, req: DDoSTrafficStatsRequest): Promise<DDoSTrafficStats> {
  const interval = req.interval || '1m';
  const gqlInterval = DDOS_INTERVALS[interval];
  if (!gqlInterval) throw new CubePathError(400, 'Bad Request', `Unsupported interval: ${interval}`);
  const startTime = toUnixSeconds(req.start_time);
  const endTime = toUnixSeconds(req.end_time);
  const filter = defined({
    startTime,
    endTime,
    destinationIps: req.destination_ips?.length ? req.destination_ips : undefined,
    interval: gqlInterval,
  });
  const data = (await http.graphql<{ ddosTrafficStats: Row }>(STATS_QUERY, { filter })).ddosTrafficStats;
  const seconds: number = data.intervalSeconds;
  // Without the edge side (edge null) REST gave null for everything the edge counts and let dropped fall back to
  // what the scrubbers dropped.
  const edgeAvailable = data.edge !== null && data.edge !== undefined;
  const scrubber = new Map<number, Row>((data.scrubber as Row[]).map((b) => [b.ts, b]));
  const rate = (n: number) => round(n / seconds, 2);
  const bits = (n: number) => round((n * 8) / seconds, 2);
  let totalPass = 0;
  let totalDrop = 0;
  let totalPackets = 0;
  let droppedPackets = 0;
  const buckets = (data.buckets as Row[]).map((b) => {
    const s = scrubber.get(b.ts);
    const dropCount = s?.dropCount ?? 0;
    const dropBytes = s?.dropBytes ?? 0;
    const droppedCount = edgeAvailable ? b.droppedCount : dropCount;
    const droppedBytes = edgeAvailable ? b.droppedBytes : dropBytes;
    totalPass += b.passCount;
    totalDrop += dropCount;
    totalPackets += b.totalCount;
    droppedPackets += droppedCount;
    return {
      timestamp: isoOffsetSeconds(b.ts),
      pass_count: b.passCount,
      drop_count: dropCount,
      pass_bytes: b.passBytes,
      drop_bytes: dropBytes,
      pass_pps: rate(b.passCount),
      drop_pps: rate(dropCount),
      pass_bps: bits(b.passBytes),
      drop_bps: bits(dropBytes),
      total_count: edgeAvailable ? b.totalCount : null,
      total_bytes: edgeAvailable ? b.totalBytes : null,
      total_pps: edgeAvailable ? rate(b.totalCount) : null,
      total_bps: edgeAvailable ? bits(b.totalBytes) : null,
      dropped_count: droppedCount,
      dropped_bytes: droppedBytes,
      dropped_pps: rate(droppedCount),
      dropped_bps: bits(droppedBytes),
    };
  });
  return {
    start_time: isoOffsetSeconds(startTime),
    end_time: isoOffsetSeconds(endTime),
    interval,
    total_pass: totalPass,
    total_drop: totalDrop,
    total_packets: edgeAvailable ? totalPackets : null,
    dropped_packets: droppedPackets,
    edge_available: edgeAvailable,
    buckets,
  } as unknown as DDoSTrafficStats;
}

// ── Kubernetes metrics ─────────────────────────────────────────────────────

const K8S_RANGES: Record<string, string> = {
  '1h': 'H1',
  '3h': 'H3',
  '6h': 'H6',
  '12h': 'H12',
  '24h': 'H24',
  '3d': 'D3',
  '7d': 'D7',
  '30d': 'D30',
};

function k8sRange(range?: KubernetesMetricsTimeRange): string {
  const value = K8S_RANGES[range ?? '1h'];
  if (!value) throw new CubePathError(400, 'Bad Request', `Unsupported time_range: ${range}`);
  return value;
}

const SERIES = 'series { name unit points { ts value } }';

const toPairs = (series: Row[]): Record<string, Array<[number, number]>> => {
  const out: Record<string, Array<[number, number]>> = {};
  for (const s of series) out[s.name] = (s.points as Row[]).map((p) => [p.ts, p.value]);
  return out;
};

/** GET /kubernetes/{uuid}/metrics over GraphQL. */
export async function kubernetesMetrics(
  http: HttpClient,
  clusterUUID: string,
  range?: KubernetesMetricsTimeRange,
): Promise<KubernetesMetrics> {
  const data = await http.graphql<{ kubernetesCluster: Row | null }>(
    `query KubernetesMetrics($uuid: ID!, $range: TimeRange!) {
  kubernetesCluster(uuid: $uuid) {
    metrics(range: $range) { start end step ${SERIES} }
  }
}`,
    { uuid: clusterUUID, range: k8sRange(range) },
  );
  if (!data?.kubernetesCluster) throw new CubePathError(404, 'Not Found', `Cluster ${clusterUUID} not found`);
  const m = data.kubernetesCluster.metrics;
  return { start: m.start, end: m.end, step: m.step, metrics: toPairs(m.series) };
}

/**
 * True for the refusal of the server of another node than `nodeName` (a failed or suspended VPS is
 * FORBIDDEN on KubernetesNode.vps): the query reads every node, the caller asked for one, and the
 * REST route never looked at the other servers. The refusal of the node asked for is kept.
 */
export function otherNodeVpsRefusal(error: GraphQLError, data: { kubernetesCluster?: Row | null } | undefined, nodeName: string): boolean {
  const p = error.path ?? [];
  if (error.extensions?.code !== 'FORBIDDEN' || p.length !== 4) return false;
  if (p[0] !== 'kubernetesCluster' || p[1] !== 'nodes' || typeof p[2] !== 'number' || p[3] !== 'vps') return false;
  const node = (data?.kubernetesCluster?.nodes as Row[] | undefined)?.[p[2]];
  return node !== undefined && node !== null && node.name !== nodeName;
}

/**
 * GET /kubernetes/{uuid}/nodes/{name}/metrics over GraphQL. The public schema has no way to ask for one
 * node, so the query reads the series of every node of the cluster and keeps the one asked for. The
 * series budget of a request (24000 points) is charged per node: 1080 points a node for 1h and 2700
 * for 3h or more. With more than 8 nodes, 3h to 30d is refused with QUERY_TOO_COMPLEX (400) and 1h
 * still answers; with more than 22 nodes every range is refused.
 */
export async function kubernetesNodeMetrics(
  http: HttpClient,
  clusterUUID: string,
  nodeName: string,
  range?: KubernetesMetricsTimeRange,
): Promise<KubernetesMetrics> {
  type NodeData = { kubernetesCluster: Row | null };
  const data = await http.graphql<NodeData>(
    `query KubernetesNodeMetrics($uuid: ID!, $range: TimeRange!) {
  kubernetesCluster(uuid: $uuid) {
    nodes {
      name
      allocatable { cpuM }
      metrics(range: $range) { start end step ${SERIES} }
      vps { metrics(range: $range, metrics: [CPU_USAGE, DISK_READ, DISK_WRITE, NETWORK_RECEIVE, NETWORK_TRANSMIT, MEMORY_USAGE]) { ${SERIES} } }
    }
  }
}`,
    { uuid: clusterUUID, range: k8sRange(range) },
    (error, partial) => otherNodeVpsRefusal(error, partial, nodeName),
  );
  if (!data?.kubernetesCluster) throw new CubePathError(404, 'Not Found', `Cluster ${clusterUUID} not found`);
  const node = (data.kubernetesCluster.nodes as Row[]).find((n) => n.name === nodeName);
  if (!node) throw new CubePathError(404, 'Not Found', `Node ${nodeName} not found`);

  const out: Record<string, Array<[number, number]>> = {};
  const allocatableM: number = node.allocatable?.cpuM ?? 0;
  for (const s of node.metrics.series as Row[]) {
    // The kubelet series keep their REST names: cpu_usage is a ratio of the allocatable CPU there.
    if (s.name === 'cpu_usage') {
      out.cpu_m = (s.points as Row[]).map((p) => [p.ts, round(p.value * allocatableM, 3)]);
    } else if (s.name === 'memory_usage') {
      out.mem_bytes = (s.points as Row[]).map((p) => [p.ts, p.value]);
    } else {
      out[s.name] = (s.points as Row[]).map((p) => [p.ts, p.value]);
    }
  }
  for (const s of (node.vps?.metrics?.series ?? []) as Row[]) {
    out[`vps_${s.name}`] = (s.points as Row[]).map((p) => [p.ts, p.value]);
  }
  return { start: node.metrics.start, end: node.metrics.end, step: node.metrics.step, metrics: out };
}

// ── Object Storage ─────────────────────────────────────────────────────────

const USAGE_QUERY = `query ObjectStorageUsage($period: String, $projectId: ID, $tier: String, $tag: [String!]) {
  objectStorageUsage(period: $period, projectId: $projectId, tier: $tier, tag: $tag) {
    period since until metricsAvailable totalCost projectedCost availableMonths
    tiers {
      tier { uuid slug name media }
      storageGibHours storageGibMonth egressBytes cdnBytes classARequests classBRequests classBCdnRequests
      replicationEgressBytes cost projectedCost
      freeTier {
        storageGbMonth { included used }
        egressGb { included used }
        requests { included used }
      }
    }
    buckets {
      uuid name status projectId tierUuid storageGibHours storageGibMonth egressBytes cdnBytes classARequests
      classBRequests classBCdnRequests replicationEgressBytes cost tags { key value }
    }
  }
}`;

/** An object of the usage report with its keys in snake_case, all levels. */
function snakeDeep(value: any): any {
  if (Array.isArray(value)) return value.map(snakeDeep);
  if (value && typeof value === 'object') {
    const out: Row = {};
    for (const [k, v] of Object.entries(value)) out[snakeKey(k)] = snakeDeep(v);
    return out;
  }
  return value;
}

/** GET /object-storage/usage over GraphQL. */
export async function objectStorageUsage(http: HttpClient, params?: ObjectStorageUsageParams): Promise<ObjectStorageUsage> {
  const data = await http.graphql<{ objectStorageUsage: Row }>(
    USAGE_QUERY,
    defined({
      period: params?.period,
      projectId: params?.project_id !== undefined ? String(params.project_id) : undefined,
      tier: params?.tier || undefined,
    }),
  );
  const u = data.objectStorageUsage;
  const out = snakeDeep(u);
  out.since = naiveSeconds(u.since);
  out.until = naiveSeconds(u.until);
  out.buckets = (u.buckets as Row[]).map((b, i) => ({
    ...out.buckets[i],
    project_id: b.projectId === null || b.projectId === undefined ? null : Number(b.projectId),
    tags: Object.fromEntries((b.tags as Row[]).map((t) => [t.key, t.value])),
  }));
  return out as ObjectStorageUsage;
}

const DELIVERIES_QUERY = `query ObjectStorageEventDeliveries($destinationUuid: ID!, $status: DeliveryStatus, $limit: Int!, $before: Count) {
  objectStorageEventDeliveries(destinationUuid: $destinationUuid, status: $status, limit: $limit, before: $before) {
    available
    deliveries {
      tsMs eventId deliveryId eventType bucketUuid ruleUuid objectKey attempt
      status httpStatus latencyMs error
    }
  }
}`;

/**
 * GET /object-storage/event-destinations/{uuid}/deliveries over GraphQL. `resolveBucketNames`
 * maps bucket uuids to names (GraphQL has no bucket_name); it is called once, and only when the
 * page has deliveries.
 */
export async function objectStorageEventDeliveries(
  http: HttpClient,
  destinationUUID: string,
  params: ListObjectStorageEventDeliveriesParams | undefined,
  resolveBucketNames: () => Promise<Map<string, string>>,
): Promise<ObjectStorageEventDeliveries> {
  const limit = params?.limit ?? 50;
  const data = await http.graphql<{ objectStorageEventDeliveries: { available: boolean; deliveries: Row[] } }>(
    DELIVERIES_QUERY,
    defined({
      destinationUuid: destinationUUID,
      status: params?.status ? params.status.toUpperCase() : undefined,
      limit,
      before: params?.before,
    }),
  );
  const page = data.objectStorageEventDeliveries;
  if (!page.available) throw new CubePathError(503, 'Service Unavailable', 'Delivery history is not available now');
  const names = page.deliveries.length ? await resolveBucketNames() : new Map<string, string>();
  const deliveries: ObjectStorageEventDelivery[] = page.deliveries.map((d) => ({
    ts: naiveMillis(d.tsMs),
    ts_ms: d.tsMs,
    event_id: d.eventId,
    delivery_id: d.deliveryId,
    event_type: d.eventType,
    bucket_uuid: d.bucketUuid,
    bucket_name: names.get(d.bucketUuid) ?? null,
    rule_uuid: d.ruleUuid,
    object_key: d.objectKey,
    attempt: d.attempt,
    status: String(d.status).toLowerCase() as ObjectStorageEventDelivery['status'],
    http_status: d.httpStatus,
    latency_ms: d.latencyMs,
    error: d.error,
  }));
  const full = deliveries.length > 0 && deliveries.length >= limit;
  return { deliveries, next_before: full ? deliveries[deliveries.length - 1].ts_ms : null };
}

// ── Managed database metrics ───────────────────────────────────────────────

/** GET /managed-databases/{uuid}/metrics over GraphQL (ManagedDatabase.metrics). */
export async function managedDatabaseMetrics(
  http: HttpClient,
  mdUUID: string,
  params?: ManagedDatabaseMetricsParams,
): Promise<ManagedDatabaseMetrics> {
  const data = await http.graphql<{ managedDatabase: Row | null }>(
    `query ManagedDatabaseMetrics($uuid: ID!, $range: TimeRange!, $metrics: [String!]) {
  managedDatabase(uuid: $uuid) {
    metrics(range: $range, metrics: $metrics) { start end step ${SERIES} }
  }
}`,
    defined({
      uuid: mdUUID,
      range: k8sRange((params?.time_range || undefined) as KubernetesMetricsTimeRange | undefined),
      metrics: params?.metrics?.length ? params.metrics : undefined,
    }),
  );
  if (!data?.managedDatabase) throw new CubePathError(404, 'Not Found', `Managed database ${mdUUID} not found`);
  const m = data.managedDatabase.metrics;
  return { start: m.start, end: m.end, step: m.step, metrics: toPairs(m.series) };
}
