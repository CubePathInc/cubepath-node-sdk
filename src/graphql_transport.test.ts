import { CubePath, CubePathError } from './index';

type Call = { url: string; method: string; headers: Record<string, string>; body?: any };

function mockFetch(...responses: Array<unknown | { status: number; body: unknown; headers?: Record<string, string> }>): Call[] {
  const calls: Call[] = [];
  let i = 0;
  global.fetch = jest.fn(async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({
      url: String(url),
      method: init?.method ?? 'GET',
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    const r: any = responses.length ? responses[Math.min(i++, responses.length - 1)] : {};
    if (r && typeof r === 'object' && 'status' in r && 'body' in r) {
      return new Response(JSON.stringify(r.body), { status: r.status, headers: r.headers });
    }
    return new Response(JSON.stringify(r), { status: 200 });
  }) as unknown as typeof fetch;
  return calls;
}

const client = (opts: Partial<ConstructorParameters<typeof CubePath>[0]> = {}) =>
  new CubePath({ apiKey: 'tok', baseURL: 'https://api.test', rateLimit: 1000, maxRetries: 0, ...opts });

const gqlError = (code: string, extensions: Record<string, unknown> = {}, message = 'boom') => ({
  errors: [{ message, extensions: { code, ...extensions } }],
  data: null,
});

describe('GraphQL transport', () => {
  afterEach(() => jest.restoreAllMocks());

  it('sends X-CubePath-Client and the user agent on REST and GraphQL requests', async () => {
    const calls = mockFetch({ data: { cdnRequests: [] } }, []);
    const c = client();
    await c.cdn.getMetrics('z1', 'requests');
    await c.cdn.listZones();
    for (const call of calls) {
      expect(call.headers['X-CubePath-Client']).toMatch(/^cubepath-node-sdk\/\d+\.\d+\.\d+$/);
      expect(call.headers['User-Agent']).toMatch(/^cubepath-node-sdk\//);
      expect(call.headers['Authorization']).toBe('Bearer tok');
    }
    expect(calls.map((x) => `${x.method} ${x.url}`)).toEqual(['POST https://api.test/graphql', 'GET https://api.test/cdn/zones']);
  });

  it('keeps the client header when the caller sets its own user agent', async () => {
    const calls = mockFetch({ data: { cdnRequests: [] } });
    await client({ userAgent: 'my-app/1.0' }).cdn.getMetrics('z1', 'requests');
    expect(calls[0].headers['User-Agent']).toBe('my-app/1.0');
    expect(calls[0].headers['X-CubePath-Client']).toMatch(/^cubepath-node-sdk\//);
  });

  it.each([
    ['BAD_USER_INPUT', 400, CubePathError.isBadRequest],
    ['NOT_FOUND', 404, CubePathError.isNotFound],
    ['FORBIDDEN', 403, (e: unknown) => e instanceof CubePathError && e.statusCode === 403],
    ['UNAUTHENTICATED', 401, (e: unknown) => e instanceof CubePathError && e.statusCode === 401],
    ['METRICS_UNAVAILABLE', 503, CubePathError.isServerError],
    ['INTERNAL_ERROR', 500, CubePathError.isServerError],
  ])('maps %s to the status %i the REST route answered', async (code, status, is) => {
    mockFetch(gqlError(code as string, { reason: 'range', maxMinutes: 360 }, 'no way'));
    const err = await client().cdn.getMetrics('z1', 'top-ips').catch((e) => e);
    expect(err).toBeInstanceOf(CubePathError);
    expect(err.statusCode).toBe(status);
    expect((is as (e: unknown) => boolean)(err)).toBe(true);
    expect(err.detail).toBe('no way');
    expect(err.code).toBe(code);
    expect(err.reason).toBe('range');
  });

  it('maps RATE_LIMITED to 429 with retryAfter in seconds', async () => {
    mockFetch(gqlError('RATE_LIMITED', { reason: 'budget', retryAfterMs: 61_500 }));
    const err = await client().cdn.getMetrics('z1', 'requests').catch((e) => e);
    expect(CubePathError.isRateLimited(err)).toBe(true);
    expect(err.retryAfter).toBe(62);
    expect(err.reason).toBe('budget');
  });

  it('retries a short RATE_LIMITED answer like a 429', async () => {
    const calls = mockFetch(gqlError('RATE_LIMITED', { reason: 'busy', retryAfterMs: 5 }), { data: { cdnRequests: [] } });
    const out = await client({ maxRetries: 2 }).cdn.getMetrics('z1', 'requests');
    expect(calls).toHaveLength(2);
    expect(out).toMatchObject({ zone_uuid: 'z1', data: [] });
  });

  it('throws a long RATE_LIMITED wait to the caller instead of sleeping', async () => {
    const calls = mockFetch(gqlError('RATE_LIMITED', { reason: 'budget', retryAfterMs: 600_000 }));
    const err = await client({ maxRetries: 3 }).cdn.getMetrics('z1', 'requests').catch((e) => e);
    expect(calls).toHaveLength(1);
    expect(err.retryAfter).toBe(600);
  });

  it('never falls back to the REST route when GraphQL fails', async () => {
    const calls = mockFetch(gqlError('METRICS_UNAVAILABLE', { reason: 'unavailable' }));
    await expect(client().cdn.getMetrics('z1', 'summary')).rejects.toBeInstanceOf(CubePathError);
    expect(calls.map((c) => c.url)).toEqual(['https://api.test/graphql']);
  });

  it('reads the message of a GraphQL error body sent with an HTTP error status', async () => {
    mockFetch({ status: 400, body: { errors: [{ message: 'bad document' }] } });
    const err = await client().cdn.getMetrics('z1', 'requests').catch((e) => e);
    expect(err.statusCode).toBe(400);
    expect(err.message).toBe('bad document');
  });
});

describe('CDN metrics over GraphQL', () => {
  afterEach(() => jest.restoreAllMocks());

  it('maps the REST filters to a CdnFilter', async () => {
    const calls = mockFetch({ data: { cdnRequests: [] } });
    await client().cdn.getMetrics('z1', 'requests', {
      minutes: 30,
      country: 'es, fr',
      asn: '64496',
      status_range: '5xx',
      cache_status: 'miss',
      device_type: 'bot',
      path_prefix: '/api',
    });
    expect(calls[0].body.query).toContain('$filter: CdnFilter');
    expect(calls[0].body.variables).toEqual({
      zoneUuid: 'z1',
      minutes: 30,
      intervalSeconds: 60,
      filter: {
        countries: ['ES', 'FR'],
        asns: [64496],
        statusRange: { min: 500, max: 600 },
        cacheStatus: 'MISS',
        deviceType: 'BOT',
        pathPrefix: '/api',
      },
    });
  });

  it('lets status win over status_range and drops the filters a route did not take', async () => {
    const calls = mockFetch({ data: { cdnTopCountries: [] } }, { data: { cdnStatusCodes: {} } });
    const cdn = client().cdn;
    await cdn.getMetrics('z1', 'top-countries', { status: '404,410', status_range: '5xx', country: 'ES' });
    expect(calls[0].body.variables.filter).toEqual({ statuses: [404, 410] });
    await cdn.getMetrics('z1', 'status-codes', { status: '404', cache_status: 'HIT' });
    expect(calls[1].body.variables.filter).toEqual({ cacheStatus: 'HIT' });
  });

  it('sends no filter variable when there is no filter, and none to the origin fields', async () => {
    const calls = mockFetch({ data: { cdnOriginServers: [] } });
    await client().cdn.getMetrics('z1', 'origin-servers', { country: 'ES' });
    expect(calls[0].body.query).not.toContain('filter');
    expect(calls[0].body.variables).toEqual({ zoneUuid: 'z1', minutes: 60, limit: 50 });
  });

  it('asks for the comparison only with compare and returns null previous and delta without it', async () => {
    const summary = {
      totalRequests: 1, totalBandwidth: 2, cacheHitRate: 3, errorRate: 4, cacheHits: 5, cacheMisses: 6, cacheHitBytes: 7,
      cacheMissBytes: 8, cacheByteHitRate: 9, error4xxRate: 1, error5xxRate: 2, from: 1796117370, to: 1796119170,
      previous: null, delta: null,
    };
    const calls = mockFetch({ data: { cdnSummary: summary } }, { data: { cdnSummary: summary } });
    const cdn = client().cdn;
    const plain = await cdn.getMetrics('z1', 'summary', { minutes: 30 });
    expect(calls[0].body.query).not.toContain('previous');
    expect(plain).toMatchObject({ previous: null, delta: null, from: '2026-12-01T09:29:30Z', to: '2026-12-01T09:59:30Z' });
    const cmp = await cdn.getMetrics('z1', 'summary', { minutes: 30, compare: 'previous_period' });
    expect(calls[1].body.variables.compare).toBe('PREVIOUS_PERIOD');
    expect(cmp).toMatchObject({ previous: null, delta: null });
  });

  it('routes bandwidth by group_by and refuses the types and groupings GraphQL does not have', async () => {
    const calls = mockFetch({ data: { cdnBandwidthByRegion: [] } });
    const cdn = client().cdn;
    await cdn.getMetrics('z1', 'bandwidth', { group_by: 'region' });
    expect(calls[0].body.query).toContain('cdnBandwidthByRegion');
    await expect(cdn.getMetrics('z1', 'bandwidth', { group_by: 'pop' })).rejects.toMatchObject({ statusCode: 400 });
    await expect(cdn.getMetrics('z1', 'nope' as any)).rejects.toMatchObject({ statusCode: 400 });
    expect(calls).toHaveLength(1);
  });

  it('serves waf and waf/events from the cdnWaf fields, as the PHP SDK does (F11-R-05)', async () => {
    const summary = { evaluated: 950000, flagged: 630, wouldBlock: 210, blocked: 45, skipped: 2000, ruleset: 'managed@2026.11', notes: ['log mode'] };
    const event = {
      timestampMs: 1796118072345, host: 'www.shop.example', method: 'GET', path: '/search', status: 200, country: 'US', asn: 64497,
      clientIp: null, score: 8, wouldBlock: true, ruleIds: ['942100'], ruleset: 'managed@2026.11', requestId: 'r1', pop: 'AMS',
    };
    const calls = mockFetch(
      {
        data: {
          summary,
          rules: [{ ruleId: '942100', category: 'sqli', description: 'SQL injection', hits: 410 }],
          paths: [{ path: '/search', hits: 380 }],
          countries: [{ country: 'US', hits: 300 }],
        },
      },
      { data: { cdnWafEvents: [event] } },
    );
    const cdn = client().cdn;
    const waf = await cdn.getMetrics('z1', 'waf', { minutes: 30 });
    expect(Object.keys(waf)).toEqual(['ruleset', 'period_minutes', 'evaluated', 'flagged', 'would_block', 'blocked', 'skipped', 'top_rules', 'top_paths', 'top_countries', 'notes']);
    expect(waf).toMatchObject({ ruleset: 'managed@2026.11', top_rules: [{ rule_id: '942100', category: 'sqli' }], top_countries: [{ country: 'US', hits: 300 }] });
    expect(calls[0].body.variables).toEqual({ zoneUuid: 'z1', minutes: 30 });
    const events: any = await cdn.getMetrics('z1', 'waf/events', { minutes: 30, limit: 2 });
    expect(events.events[0]).toMatchObject({ timestamp: '2026-12-01T09:41:12.345Z', client_ip: null, rule_ids: ['942100'], pop: 'AMS' });
    expect(events.visitor_data_visible).toBe(false);
    expect(calls[1].body.variables).toEqual({ zoneUuid: 'z1', minutes: 30, limit: 2, minScore: 0 });
  });

  it('gives null percentiles for no samples and falls back to AS<n> for an unnamed ASN', async () => {
    const empty = { samples: 0, p50: 0, p95: 0, p99: 0 };
    const calls = mockFetch({ data: { cdnLatency: { total: empty, hit: empty, miss: empty } } }, {
      data: { cdnTopAsns: [{ asn: 64500, organization: '', requests: 1, bandwidth: 2 }] },
    });
    const cdn = client().cdn;
    const lat: any = await cdn.getMetrics('z1', 'latency');
    expect(lat.ttfb.total).toEqual({ samples: 0, p50_ms: null, p95_ms: null, p99_ms: null });
    const asn: any = await cdn.getMetrics('z1', 'top-asn');
    expect(asn.data[0].asn_name).toBe('AS64500');
    expect(calls).toHaveLength(2);
  });

  it('gives null latencies when no attempt was answered, one decimal of share and a last_seen without milliseconds (C05)', async () => {
    const none = { originRequests: 10, answered: 0, failed: 10, status5xx: 0, p50Ms: 0, p95Ms: 0, p99Ms: 0, totalP95Ms: 0 };
    mockFetch(
      { data: { cdnOriginSummary: { ...none, status2xx: 0, status3xx: 0, status4xx: 0, bytesRead: 0, edgeIncluded: false } } },
      {
        data: {
          cdnOriginServers: [
            { ...none, server: 'a', originRequests: 1, status4xx: 0, bytesRead: 0, lastSeenMs: 0 },
            { ...none, server: 'b', originRequests: 2, answered: 2, p50Ms: 12.345, p95Ms: 20, totalP95Ms: 30, status4xx: 0, bytesRead: 0, lastSeenMs: 1796117990123 },
          ],
        },
      },
      { data: { cdnOriginSeries: [{ ts: 1796117990, originRequests: 5, answered: 0, failed: 5, status5xx: 0, p50Ms: 0, p95Ms: 0, p99Ms: 0 }] } },
    );
    const cdn = client().cdn;
    const origin: any = await cdn.getMetrics('z1', 'origin');
    expect(origin.response_time_p50_ms).toBeNull();
    expect(origin.response_time_p95_ms).toBeNull();
    expect(origin.response_time_p99_ms).toBeNull();
    expect(origin.total_time_p95_ms).toBeNull();
    const servers: any = await cdn.getMetrics('z1', 'origin-servers');
    expect(servers.data[0]).toMatchObject({ share_pct: 33.3, response_time_p50_ms: null, total_time_p95_ms: null, last_seen: null });
    expect(servers.data[1]).toMatchObject({ share_pct: 66.7, response_time_p50_ms: 12.35, last_seen: '2026-12-01T09:39:50Z' });
    const series: any = await cdn.getMetrics('z1', 'origin-timeseries');
    expect(series.data[0].response_time_p50_ms).toBeNull();
  });

  it('answers the country code in country_name, not a display name (F11-R-02)', async () => {
    mockFetch({ data: { cdnTopCountries: [{ country: 'ES', requests: 3, bandwidth: 4 }] } });
    const r: any = await client().cdn.getMetrics('z1', 'top-countries');
    expect(r.data).toEqual([{ country_code: 'ES', country_name: 'ES', requests: 3, bandwidth: 4 }]);
  });

  it('keeps a stale cache series sorted and sums hits and misses of the same bucket', async () => {
    mockFetch({
      data: {
        cdnCache: [
          { ts: 120, cacheStatus: 'MISS', requests: 1, bytes: 10 },
          { ts: 60, cacheStatus: 'HIT', requests: 3, bytes: 30 },
          { ts: 60, cacheStatus: 'MISS', requests: 1, bytes: 10 },
        ],
      },
    });
    const out: any = await client().cdn.getMetrics('z1', 'cache');
    expect(out.data.map((p: any) => p.timestamp)).toEqual(['1970-01-01 00:01:00', '1970-01-01 00:02:00']);
    expect(out).toMatchObject({ hits: 3, misses: 2, hit_rate: 60, hit_bytes: 30, miss_bytes: 20, byte_hit_rate: 60 });
  });
});

describe('security, DDoS, Kubernetes and Object Storage over GraphQL', () => {
  afterEach(() => jest.restoreAllMocks());

  it('sends the four matcher names of a rule uuid in the timeline filter too (C12, SEC-F11-02)', async () => {
    const calls = mockFetch({ data: { cdnSecurityTimeline: [] } });
    await client().cdn.securityTimeline('z1', { minutes: 60, rule_uuid: 'AABBCCDD-1111-2222-3333-444455556666' });
    expect(calls[0].body.variables.filter.ruleNames).toEqual([
      'raabbccdd',
      'raabbccdd111122223333444455556666',
      'raabbccdd_blk',
      'raabbccdd111122223333444455556666_blk',
    ]);
  });

  it('labels the rows with the displayLabel of the service, in one GraphQL request and no REST read (C12)', async () => {
    const none = { uuid: null, name: null, type: null };
    const row = (key: string, displayLabel: string, resolvedRule?: unknown) => ({
      key,
      label: key,
      displayLabel,
      ...(resolvedRule ? { resolvedRule } : {}),
      events: 1,
      blocked: 1,
      challenged: 0,
      monitored: 0,
      rateLimited: 0,
    });
    const calls = mockFetch(
      {
        data: {
          cdnSecurityTop: [
            row('r11112222', 'Block bots', { kind: 'customer', uuid: '11112222-0000-4000-8000-000000000001', name: 'Block bots', type: 'firewall_ua' }),
            row('attack_live', 'Under attack', { kind: 'system', uuid: null, name: 'Under attack', type: null }),
            row('r99990000', 'r99990000', { kind: 'unknown', ...none }),
            row('waf', 'waf', { kind: 'system', ...none }),
            row('r12345678', 'r12345678', { kind: 'customer', uuid: '12345678-0000-4000-8000-000000000001', name: '', type: 'block' }),
          ],
        },
      },
      { data: { cdnSecurityTop: [row('rep_firehol', 'Listed by FireHOL level1'), row('blocked_ip', 'blocked_ip')] } },
      // By asn the label is the organization and displayLabel is not asked for.
      { data: { cdnSecurityTop: [{ key: '64496', label: 'Example Org', events: 1, blocked: 1, challenged: 0, monitored: 0, rateLimited: 0 }] } },
    );
    const cdn = client().cdn;
    const byRule = await cdn.securityAnalytics('z1', 'rule');
    expect(byRule.data.map((r) => r.label)).toEqual(['Block bots', 'Under attack', 'r99990000', 'waf', 'r12345678']);
    // REST gave only the label: the rule of the row is not part of the answer.
    expect(byRule.data[0]).toEqual({ key: 'r11112222', label: 'Block bots', events: 1, blocked: 1, challenged: 0, monitored: 0, rate_limited: 0 });
    expect(calls[0].body.query).toContain('query CdnSecurityAnalyticsByRule(');
    expect(calls[0].body.query).toContain('key label displayLabel resolvedRule { kind uuid name type } events');
    const byReason = await cdn.securityAnalytics('z1', 'reason');
    expect(byReason.data.map((r) => r.label)).toEqual(['Listed by FireHOL level1', 'blocked_ip']);
    expect(calls[1].body.query).toContain('query CdnSecurityAnalytics(');
    expect(calls[1].body.query).toContain('key label displayLabel events');
    expect(calls[1].body.query).not.toContain('resolvedRule');
    const byAsn = await cdn.securityAnalytics('z1', 'asn');
    expect(byAsn.data.map((r) => [r.key, r.label])).toEqual([['64496', 'Example Org']]);
    expect(calls[2].body.query).not.toContain('displayLabel');
    expect(calls.map((c) => c.url)).toEqual(Array(3).fill('https://api.test/graphql'));
  });

  it.each(['ip', 'asn', 'country', 'path', 'user_agent', 'pop', 'ja4'] as const)(
    'by %s sends the query of every GraphQL image, without displayLabel, and keeps label',
    async (by) => {
      // displayLabel is label by every dimension but rule and reason (REST renamed only those two), so these calls do not
      // depend on the image that serves displayLabel.
      const calls = mockFetch({
        data: { cdnSecurityTop: [{ key: 'k1', label: 'Label 1', events: 2, blocked: 1, challenged: 1, monitored: 0, rateLimited: 0 }] },
      });
      const out = await client().cdn.securityAnalytics('z1', by, { action: 'blocked' });
      expect(out.data).toEqual([{ key: 'k1', label: 'Label 1', events: 2, blocked: 1, challenged: 1, monitored: 0, rate_limited: 0 }]);
      expect(calls[0].body.query.replace(/\s+/g, ' ')).toBe(
        'query CdnSecurityAnalytics($zoneUuid: ID!, $minutes: Int!, $by: CdnSecurityTopBy!, $limit: Int!, $filter: CdnSecurityTopFilter) { ' +
          'cdnSecurityTop(zoneUuid: $zoneUuid, minutes: $minutes, by: $by, limit: $limit, filter: $filter) { ' +
          'key label events blocked challenged monitored rateLimited } }',
      );
      expect(calls[0].body.variables).toEqual({ zoneUuid: 'z1', minutes: 60, by: by.toUpperCase(), limit: 20, filter: { actions: ['blocked'] } });
    },
  );

  it('sends the rule query with the filter and fails as the server does before it serves displayLabel', async () => {
    const calls = mockFetch({
      data: null,
      errors: [{ message: 'Cannot query field "displayLabel" on type "CdnSecurityTopRow".', extensions: { code: 'GRAPHQL_VALIDATION_FAILED' } }],
    });
    const err = await client()
      .cdn.securityAnalytics('z1', 'rule', { action: 'blocked', rule_uuid: '3c2d1e0f-7a8b-4c9d-8e1f-2a3b4c5d6e7f' })
      .catch((e) => e);
    expect(err).toBeInstanceOf(CubePathError);
    expect(err).toMatchObject({ statusCode: 400, code: 'GRAPHQL_VALIDATION_FAILED' });
    expect(calls).toHaveLength(1);
    expect(calls[0].body.query.replace(/\s+/g, ' ')).toBe(
      'query CdnSecurityAnalyticsByRule($zoneUuid: ID!, $minutes: Int!, $by: CdnSecurityTopBy!, $limit: Int!, $filter: CdnSecurityTopFilter) { ' +
        'cdnSecurityTop(zoneUuid: $zoneUuid, minutes: $minutes, by: $by, limit: $limit, filter: $filter) { ' +
        'key label displayLabel resolvedRule { kind uuid name type } events blocked challenged monitored rateLimited } }',
    );
    expect(calls[0].body.variables.filter).toEqual({
      actions: ['blocked'],
      ruleNames: ['r3c2d1e0f', 'r3c2d1e0f7a8b4c9d8e1f2a3b4c5d6e7f', 'r3c2d1e0f_blk', 'r3c2d1e0f7a8b4c9d8e1f2a3b4c5d6e7f_blk'],
    });
  });

  it('widens the security timeline bucket for a long window and maps the filters', async () => {
    const calls = mockFetch({ data: { cdnSecurityTimeline: [] } });
    await client().cdn.securityTimeline('z1', { minutes: 43200, action: 'blocked', reason: 'rate_limit' });
    expect(calls[0].body.variables).toEqual({
      zoneUuid: 'z1',
      minutes: 43200,
      bucketSeconds: 1728,
      filter: { actions: ['blocked'], reason: 'rate_limit' },
    });
  });

  it('turns the capture body into a DdosCaptureFilter and never sends the stats interval as text', async () => {
    const calls = mockFetch({ data: { ddosTrafficCapture: [] } }, { data: { ddosTrafficStats: { intervalSeconds: 3600, scrubber: [], edge: null, buckets: [] } } });
    const ddos = client().ddosMitigation.traffic;
    const cap = await ddos.capture({
      start_time: '2026-12-01T10:00:00+01:00',
      end_time: '2026-12-01T10:05:00+01:00',
      destination_ip: '192.0.2.50',
      include_protocols: ['udp'],
      exclude_src_ports: [53],
      has_payload: true,
    });
    expect(calls[0].body.variables.filter).toEqual({
      startTime: 1796115600,
      endTime: 1796115900,
      destinationIp: '192.0.2.50',
      includeProtocols: ['UDP'],
      excludeSrcPorts: [53],
      hasPayload: true,
    });
    expect(cap).toEqual({ start_time: '2026-12-01T09:00:00+00:00', end_time: '2026-12-01T09:05:00+00:00', total_logs: 0, logs: [] });
    const stats: any = await ddos.stats({ start_time: '2026-12-01T09:00:00Z', end_time: '2026-12-01T10:00:00Z', interval: '1h' });
    expect(calls[1].body.variables.filter.interval).toBe('H1');
    expect(stats).toMatchObject({ edge_available: false, total_packets: null, buckets: [] });
    await expect(ddos.stats({ start_time: '2026-12-01T09:00:00Z', end_time: '2026-12-01T10:00:00Z', interval: '2m' })).rejects.toMatchObject({ statusCode: 400 });
  });

  it('gives null totals and drops-as-dropped when the edge side is not available (C09)', async () => {
    const stats = (edge: unknown) => ({
      data: {
        ddosTrafficStats: {
          intervalSeconds: 60,
          scrubber: [{ ts: 1796115600, passCount: 6000, dropCount: 600, passBytes: 600000, dropBytes: 60000 }],
          edge,
          buckets: [{ ts: 1796115600, passCount: 6000, droppedCount: 0, totalCount: 0, passBytes: 600000, droppedBytes: 0, totalBytes: 0 }],
        },
      },
    });
    mockFetch(stats(null), stats([{ ts: 1796115600, totalCount: 7200, totalBytes: 720000 }]));
    const req = { start_time: '2026-12-01T10:00:00+01:00', end_time: '2026-12-01T10:01:00+01:00' };
    const none: any = await client().ddosMitigation.traffic.stats(req);
    expect(none).toMatchObject({ edge_available: false, total_packets: null, dropped_packets: 600, total_drop: 600 });
    expect(none.buckets[0]).toMatchObject({
      total_count: null,
      total_bytes: null,
      total_pps: null,
      total_bps: null,
      dropped_count: 600,
      dropped_bytes: 60000,
      dropped_pps: 10,
      dropped_bps: 8000,
    });
    const some: any = await client().ddosMitigation.traffic.stats(req);
    expect(some).toMatchObject({ edge_available: true, total_packets: 0 });
    expect(some.buckets[0].total_count).toBe(0);
  });

  it('maps every time range of Kubernetes metrics and 404s on an unknown node or cluster', async () => {
    const calls = mockFetch(
      { data: { kubernetesCluster: { metrics: { start: 1, end: 2, step: 3, series: [] } } } },
      { data: { kubernetesCluster: { nodes: [{ name: 'a', allocatable: { cpuM: 1000 }, metrics: { start: 1, end: 2, step: 3, series: [] }, vps: null }] } } },
      { data: { kubernetesCluster: null } },
    );
    const k = client().kubernetes;
    await k.getMetrics('k1', '30d');
    expect(calls[0].body.variables).toEqual({ uuid: 'k1', range: 'D30' });
    await expect(k.getNodeMetrics('k1', 'missing')).rejects.toMatchObject({ statusCode: 404 });
    expect(calls[1].body.variables.range).toBe('H1');
    await expect(k.getMetrics('gone')).rejects.toMatchObject({ statusCode: 404 });
  });

  it('asks for all the series of the node VPS and prefixes each with vps_ (C14)', async () => {
    const names = ['cpu_usage', 'disk_read_usage', 'disk_write_usage', 'network_receive_usage', 'network_transmit_usage', 'memory_usage'];
    const calls = mockFetch({
      data: {
        kubernetesCluster: {
          nodes: [
            {
              name: 'a',
              allocatable: { cpuM: 1000 },
              metrics: { start: 1, end: 2, step: 3, series: [] },
              vps: { metrics: { series: names.map((name) => ({ name, unit: 'RATIO', points: [{ ts: 1, value: 0.5 }] })) } },
            },
          ],
        },
      },
    });
    const m = await client().kubernetes.getNodeMetrics('k1', 'a');
    // All six, in the order of the REST VPS_METRICS, as the kubernetes-node-metrics fixture asks (not only CPU_USAGE).
    expect(calls[0].body.query).toContain('metrics: [CPU_USAGE, DISK_READ, DISK_WRITE, NETWORK_RECEIVE, NETWORK_TRANSMIT, MEMORY_USAGE]');
    expect(Object.keys(m.metrics).sort()).toEqual(names.map((n) => `vps_${n}`).sort());
  });

  const k8sNode = (name: string, vps: unknown = null) => ({
    name,
    allocatable: { cpuM: 1000 },
    metrics: { start: 1, end: 2, step: 3, series: [{ name: 'ready', unit: 'RATIO', points: [{ ts: 1, value: 1 }] }] },
    vps,
  });
  const refusal = (index: number) => ({
    message: 'This VPS is suspended',
    path: ['kubernetesCluster', 'nodes', index, 'vps'],
    extensions: { code: 'FORBIDDEN' },
  });

  it('reads a node when the server of another node is refused (failed or suspended VPS)', async () => {
    const vps = { metrics: { series: [{ name: 'cpu_usage', unit: 'RATIO', points: [{ ts: 1, value: 0.5 }] }] } };
    mockFetch({ data: { kubernetesCluster: { nodes: [k8sNode('a'), k8sNode('b', vps)] } }, errors: [refusal(0)] });
    const m = await client().kubernetes.getNodeMetrics('k1', 'b');
    expect(m.metrics.ready).toEqual([[1, 1]]);
    expect(m.metrics.vps_cpu_usage).toEqual([[1, 0.5]]);
  });

  it('keeps the refusal of the server of the node asked for, and any other error', async () => {
    const data = { kubernetesCluster: { nodes: [k8sNode('a'), k8sNode('b')] } };
    mockFetch({ data, errors: [refusal(0)] });
    await expect(client().kubernetes.getNodeMetrics('k1', 'a')).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
    mockFetch({ data, errors: [refusal(0), { message: 'down', path: ['kubernetesCluster', 'nodes', 0, 'metrics'], extensions: { code: 'METRICS_UNAVAILABLE' } }] });
    await expect(client().kubernetes.getNodeMetrics('k1', 'b')).rejects.toMatchObject({ statusCode: 503 });
  });

  it('answers 400 QUERY_TOO_COMPLEX for 30d on a cluster of 9 nodes (budget of 24000 points, 2700 a node)', async () => {
    // What the server answers when the ninth node goes over the budget: the null bubbles up to the cluster.
    const calls = mockFetch({
      data: { kubernetesCluster: null },
      errors: [
        {
          message: 'Query exceeds the metrics budget of 200 series-equivalents per request; ask for fewer resources, fewer metrics or a shorter range.',
          path: ['kubernetesCluster', 'nodes', 8, 'vps', 'metrics'],
          extensions: { code: 'QUERY_TOO_COMPLEX' },
        },
      ],
    });
    const err = await client().kubernetes.getNodeMetrics('k1', 'worker-1', '30d').catch((e) => e);
    expect(calls).toHaveLength(1);
    expect(calls[0].body.variables).toEqual({ uuid: 'k1', range: 'D30' });
    expect(err).toBeInstanceOf(CubePathError);
    expect(err).toMatchObject({ statusCode: 400, code: 'QUERY_TOO_COMPLEX' });
    expect(err.detail).toContain('shorter range');
  });

  it('pages the deliveries with next_before and names the buckets once per page', async () => {
    const delivery = (ts: number) => ({
      tsMs: ts, eventId: 'e', deliveryId: 'd', eventType: 't', bucketUuid: 'b1', ruleUuid: 'r', objectKey: 'k',
      attempt: 1, status: 'FAILED', httpStatus: 500, latencyMs: 3, error: 'x',
    });
    const calls = mockFetch(
      { data: { objectStorageEventDeliveries: { available: true, deliveries: [delivery(300), delivery(200)] } } },
      [{ uuid: 'b1', name: 'assets' }],
      { data: { objectStorageEventDeliveries: { available: true, deliveries: [delivery(100)] } } },
      [{ uuid: 'b1', name: 'assets' }],
    );
    const os = client().objectStorage;
    const page = await os.listEventDeliveries('d1', { status: 'failed', limit: 2, before: 400 });
    expect(calls[0].body.variables).toEqual({ destinationUuid: 'd1', status: 'FAILED', limit: 2, before: 400 });
    expect(page.next_before).toBe(200);
    expect(page.deliveries.map((d) => [d.status, d.bucket_name])).toEqual([['failed', 'assets'], ['failed', 'assets']]);
    const last = await os.listEventDeliveries('d1', { limit: 2 });
    expect(last.next_before).toBeNull();
    expect(calls.map((c) => c.url.replace('https://api.test', ''))).toEqual(['/graphql', '/object-storage/buckets', '/graphql', '/object-storage/buckets']);
  });

  it('answers 503 when the delivery history is not available', async () => {
    mockFetch({ data: { objectStorageEventDeliveries: { available: false, deliveries: [] } } });
    await expect(client().objectStorage.listEventDeliveries('d1')).rejects.toMatchObject({ statusCode: 503 });
  });

  describe('managed database metrics', () => {
    const answer = {
      data: {
        managedDatabase: {
          metrics: {
            start: 1,
            end: 2,
            step: 30,
            series: [
              { name: 'up', unit: 'RATIO', points: [] },
              { name: 'cpu', unit: 'RATIO', points: [{ ts: 1, value: 0.5 }] },
            ],
          },
        },
      },
    };

    it('sends the preset and the names as variables and keeps the REST shape', async () => {
      const calls = mockFetch(answer, answer);
      const md = client().managedDatabases;
      const out = await md.getMetrics('m1');
      expect(out).toEqual({ start: 1, end: 2, step: 30, metrics: { up: [], cpu: [[1, 0.5]] } });
      await md.getMetrics('m1', { metrics: ['cpu'], time_range: '7d' });
      expect(calls.map((x) => x.url)).toEqual(['https://api.test/graphql', 'https://api.test/graphql']);
      expect(calls[0].body.variables).toEqual({ uuid: 'm1', range: 'H1' });
      expect(calls[1].body.variables).toEqual({ uuid: 'm1', range: 'D7', metrics: ['cpu'] });
    });

    it('fails a range GraphQL has no enum for before any request, with no REST fallback', async () => {
      const calls = mockFetch(answer);
      await expect(client().managedDatabases.getMetrics('m1', { time_range: '2h' })).rejects.toMatchObject({
        statusCode: 400,
      });
      expect(calls).toHaveLength(0);
    });

    it('maps an unknown instance, an unknown metric and a metrics outage to the errors of the client', async () => {
      mockFetch({ data: { managedDatabase: null } });
      await expect(client().managedDatabases.getMetrics('m1')).rejects.toMatchObject({ statusCode: 404 });
      mockFetch({ status: 200, body: gqlError('BAD_USER_INPUT', {}, "Metric 'x' is not supported.") });
      await expect(client().managedDatabases.getMetrics('m1', { metrics: ['x'] })).rejects.toMatchObject({
        statusCode: 400,
      });
      mockFetch({ status: 200, body: gqlError('METRICS_UNAVAILABLE') });
      await expect(client().managedDatabases.getMetrics('m1')).rejects.toMatchObject({ statusCode: 503 });
    });
  });
});
