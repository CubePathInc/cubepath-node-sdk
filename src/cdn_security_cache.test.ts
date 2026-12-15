import { CubePath } from './index';

type Call = { url: string; method: string; body?: any };

function mockFetch(...responses: unknown[]): Call[] {
  const calls: Call[] = [];
  let i = 0;
  global.fetch = jest.fn(async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({
      url: String(url),
      method: init?.method ?? 'GET',
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    const responseBody = responses.length ? responses[Math.min(i++, responses.length - 1)] : {};
    return new Response(JSON.stringify(responseBody), { status: 200 });
  }) as unknown as typeof fetch;
  return calls;
}

const client = () => new CubePath({ apiKey: 'test-key', baseURL: 'https://api.test', rateLimit: 1000 });

describe('CDN cache limits, bot protection and security', () => {
  afterEach(() => jest.restoreAllMocks());

  it('reads the new zone fields', async () => {
    mockFetch({
      uuid: 'z1',
      cache_limits: { max_object_bytes: 1048576, cache_rules: { max: 5 }, quota_bytes: null },
      bot_protection: { mode: 'log', ai_crawlers: 'block', available: true, log_available: false },
      security: { level: 'medium', level_effective: 'under_attack', available: true, lists: { low: ['cp-firehol1'] } },
    });
    const z = await client().cdn.getZone('z1');
    expect(z.cache_limits?.max_object_bytes).toBe(1048576);
    expect(z.bot_protection?.mode).toBe('log');
    expect(z.security?.level_effective).toBe('under_attack');
    expect(z.security?.lists.low).toEqual(['cp-firehol1']);
  });

  it('gets the cache limits with their usage', async () => {
    const calls = mockFetch({ cache_rules: { max: 5, used: 2 }, purge: { per_hour: 10, used_last_hour: 3 } });
    const l = await client().cdn.getCacheLimits('z1');
    expect(calls[0]).toMatchObject({ url: 'https://api.test/cdn/zones/z1/cache-limits', method: 'GET' });
    expect(l.cache_rules.used).toBe(2);
  });

  it('sends bot_protection and security only when set', async () => {
    const calls = mockFetch({});
    await client().cdn.updateZone('z1', { bot_protection: { ai_crawlers: 'block' }, security: { level: 'high' } });
    await client().cdn.updateZone('z1', { name: 'n' });
    expect(calls[0].body).toEqual({ bot_protection: { ai_crawlers: 'block' }, security: { level: 'high' } });
    expect(calls[1].body).toEqual({ name: 'n' });
  });

  it('ranks security events and returns the timeline over GraphQL', async () => {
    const calls = mockFetch(
      {
        data: {
          cdnSecurityTop: [
            {
              key: 'k',
              label: 'k',
              displayLabel: 'l',
              resolvedRule: { kind: 'unknown', uuid: null, name: null, type: null },
              events: 10,
              blocked: 4,
              challenged: 3,
              monitored: 2,
              rateLimited: 1,
            },
          ],
        },
      },
      { data: { cdnSecurityTimeline: [] } },
    );
    const r = await client().cdn.securityAnalytics('z1', 'rule', { minutes: 60, rule_uuid: '1A2B3C4D-0000-4000-8000-0123456789AB' });
    expect(calls[0]).toMatchObject({ url: 'https://api.test/graphql', method: 'POST' });
    expect(calls[0].body.variables).toEqual({
      zoneUuid: 'z1',
      minutes: 60,
      by: 'RULE',
      limit: 20,
      filter: {
        ruleNames: [
          'r1a2b3c4d',
          'r1a2b3c4d0000400080000123456789ab',
          'r1a2b3c4d_blk',
          'r1a2b3c4d0000400080000123456789ab_blk',
        ],
      },
    });
    expect(r.data[0]).toEqual({ key: 'k', label: 'l', events: 10, blocked: 4, challenged: 3, monitored: 2, rate_limited: 1 });
    const t = await client().cdn.securityTimeline('z1');
    expect(calls).toHaveLength(2);
    expect(calls[1].body.variables).toEqual({ zoneUuid: 'z1', minutes: 60, bucketSeconds: 300 });
    expect(t).toEqual([]);
  });

  it('lists the top JA4 fingerprints over GraphQL', async () => {
    const calls = mockFetch({
      data: { cdnTopJa4: [{ ja4: 't13d1516h2_8daaf6152771_02713d6af862', requests: 7, userAgent: 'curl' }] },
    });
    const r = await client().cdn.topJa4('z1', { minutes: 30 });
    expect(calls[0].url).toBe('https://api.test/graphql');
    expect(calls[0].body.variables).toEqual({ zoneUuid: 'z1', minutes: 30, limit: 20 });
    expect(r.data[0]).toEqual({ ja4: 't13d1516h2_8daaf6152771_02713d6af862', requests: 7, user_agent_sample: 'curl' });
  });
});
