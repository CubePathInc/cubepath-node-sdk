/**
 * Contract tests: for every REST route the SDK moved to GraphQL, the method sends the query of
 * the shared fixtures (src/__fixtures__/restshape, copied from cubepath-graphql testdata) and,
 * given the GraphQL answer recorded there, returns what the REST answer recorded there held.
 * `MISSING` lists what the GraphQL field cannot give back (the fixtures README says why).
 */
import * as fs from 'fs';
import * as path from 'path';
import { CubePath } from './index';

const ROOT = path.join(__dirname, '__fixtures__', 'restshape');
const index = JSON.parse(fs.readFileSync(path.join(ROOT, 'index.json'), 'utf8')) as {
  routes: Array<{ id: string; rest: { method: string; path: string } }>;
};

const read = (id: string, file: string) => JSON.parse(fs.readFileSync(path.join(ROOT, id, file), 'utf8'));
const readText = (id: string, file: string) => fs.readFileSync(path.join(ROOT, id, file), 'utf8');
const squash = (q: string) => q.replace(/\s+/g, ' ').trim();
const stripNulls = (v: any): any =>
  Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null && x !== undefined));

/** REST keys the GraphQL field has no data for: the caller knows them or they are derived server side. */
const WINDOW = ['domain', 'from', 'to'];
const MISSING: Record<string, string[]> = {
  'cdn-metrics-summary': ['domain'],
  'cdn-security-analytics': ['domain', 'retention_days', 'visitor_data_visible'],
  'cdn-security-analytics-rule': ['domain', 'retention_days', 'visitor_data_visible'],
};
const missing = (id: string): string[] => MISSING[id] ?? (id.startsWith('cdn-metrics-') ? WINDOW : []);

type Call = { url: string; method: string; headers: Record<string, string>; body?: any };

function install(id: string): Call[] {
  const calls: Call[] = [];
  const rest = read(id, 'rest.response.json');
  global.fetch = jest.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    calls.push({
      url: u,
      method: init?.method ?? 'GET',
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    let body: unknown;
    if (u.endsWith('/graphql')) {
      body = read(id, 'graphql.response.json');
      if (id === 'kubernetes-node-metrics') {
        // The node query also asks for the allocatable CPU: 2000 m, the figure the fixture divides by.
        body = JSON.parse(JSON.stringify(body));
        (body as any).data.kubernetesCluster.nodes[0].allocatable = { cpuM: 2000 };
      }
    } else if (u.endsWith('/object-storage/buckets')) {
      const seen = new Map<string, string>();
      for (const d of rest.deliveries) if (d.bucket_name) seen.set(d.bucket_uuid, d.bucket_name);
      body = [...seen].map(([uuid, name]) => ({ uuid, name }));
    } else {
      throw new Error(`unexpected REST call ${init?.method} ${u}`);
    }
    return new Response(JSON.stringify(body), { status: 200 });
  }) as unknown as typeof fetch;
  return calls;
}

const client = () => new CubePath({ apiKey: 'tok', baseURL: 'https://api.test', rateLimit: 1000, maxRetries: 0 });

/** Calls the SDK method that stands for the REST request of the fixture. */
function invoke(id: string): Promise<unknown> {
  const req = read(id, 'rest.request.json');
  const c = client();
  const q = req.query ?? {};
  const segs = String(req.path).split('/').filter(Boolean);
  if (id.startsWith('cdn-metrics-')) {
    const zone = segs[2];
    const type = segs[4] as any;
    return c.cdn.getMetrics(zone, type, q);
  }
  switch (id) {
    case 'cdn-security-analytics':
    case 'cdn-security-analytics-rule': {
      const { by, ...rest } = q;
      return c.cdn.securityAnalytics(segs[2], by, rest);
    }
    case 'cdn-security-timeline':
      return c.cdn.securityTimeline(segs[2], q);
    case 'ddos-traffic-capture':
      return c.ddosMitigation.traffic.capture(req.body);
    case 'ddos-traffic-stats':
      return c.ddosMitigation.traffic.stats(req.body);
    case 'kubernetes-metrics':
      return c.kubernetes.getMetrics(segs[1], q.time_range);
    case 'kubernetes-node-metrics':
      return c.kubernetes.getNodeMetrics(segs[1], segs[3], q.time_range);
    case 'managed-database-metrics':
      return c.managedDatabases.getMetrics(segs[1], {
        metrics: String(q.metrics).split(','),
        time_range: q.time_range,
      });
    case 'object-storage-event-deliveries':
      return c.objectStorage.listEventDeliveries(segs[2], q);
    case 'object-storage-usage':
      return c.objectStorage.getUsage(q.period ? { period: q.period } : undefined);
  }
  throw new Error(`no driver for ${id}`);
}

describe('REST shape fixtures', () => {
  afterEach(() => jest.restoreAllMocks());

  it('has the 34 routes of the node SDK', () => {
    expect(index.routes).toHaveLength(34);
  });

  for (const route of index.routes) {
    it(`${route.id}: same query, same output as ${route.rest.method} ${route.rest.path}`, async () => {
      const calls = install(route.id);
      const out = await invoke(route.id);

      const gql = calls.filter((x) => x.url.endsWith('/graphql'));
      expect(gql).toHaveLength(1);
      expect(gql[0].method).toBe('POST');
      // Only the buckets list (to name the buckets of the deliveries) is allowed besides GraphQL.
      expect(calls.filter((x) => !x.url.endsWith('/graphql')).map((x) => x.url)).toEqual(
        route.id === 'object-storage-event-deliveries' ? ['https://api.test/object-storage/buckets'] : [],
      );

      let expectedQuery = squash(readText(route.id, 'graphql.query.graphql'));
      let sentQuery = squash(gql[0].body.query);
      if (route.id === 'kubernetes-node-metrics') sentQuery = sentQuery.replace('allocatable { cpuM } ', '');
      expect(sentQuery).toBe(expectedQuery);
      expect(stripNulls(gql[0].body.variables)).toEqual(stripNulls(read(route.id, 'graphql.variables.json')));

      const recorded = read(route.id, 'rest.response.json');
      const expected = Array.isArray(recorded) ? recorded : { ...recorded };
      if (!Array.isArray(expected)) for (const key of missing(route.id)) delete expected[key];
      expect(out).toEqual(expected);
    });
  }

  it('sends the client header, the user agent and the token on every request', async () => {
    const calls = install('cdn-metrics-requests');
    await invoke('cdn-metrics-requests');
    const h = calls[0].headers;
    expect(h['X-CubePath-Client']).toMatch(/^cubepath-node-sdk\/\d+\.\d+\.\d+$/);
    expect(h['User-Agent']).toMatch(/^cubepath-node-sdk\/\d+\.\d+\.\d+$/);
    expect(h['Authorization']).toBe('Bearer tok');
  });
});
