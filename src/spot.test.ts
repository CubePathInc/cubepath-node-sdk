import { CubePath, verifyStorageEventSignature, SpotEvent } from './index';
import { createHmac } from 'crypto';

type Call = { url: string; method: string; body?: any };

function mockFetch(...responses: unknown[]): Call[] {
  const calls: Call[] = [];
  let i = 0;
  global.fetch = jest.fn(async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const body = responses.length ? responses[Math.min(i++, responses.length - 1)] : {};
    return new Response(JSON.stringify(body), { status: 200 });
  }) as unknown as typeof fetch;
  return calls;
}

const client = () => new CubePath({ apiKey: 'k', baseURL: 'https://api.test', rateLimit: 1000, maxRetries: 0 });
const routes = (calls: Call[]) => calls.map((c) => `${c.method} ${c.url.replace('https://api.test', '')}`);

const notice = {
  id: '6f1c2a0e-8b1d-4c63-9e1f-0a5b7d3c9e11',
  action: 'delete',
  notice_at: '2026-12-10T10:00:00Z',
  action_at: '2026-12-10T10:02:00Z',
  hard_stop_at: '2026-12-10T10:02:30Z',
};

describe('Spot', () => {
  afterEach(() => jest.restoreAllMocks());

  it('reads the spot block of a VPS and its history', async () => {
    const calls = mockFetch({ interruption: notice, interruption_risk: 'normal' }, { interruptions: [], next_before: null });
    const c = client();
    const spot = await c.vps.spot(12345);
    expect(spot.interruption?.action_at).toBe('2026-12-10T10:02:00Z');
    expect(spot.interruption_risk).toBe('normal');
    await c.vps.spotInterruptions('12345', { state: 'completed', limit: 20, before: '2026-12-10T10:00:00Z' });
    expect(routes(calls)).toEqual([
      'GET /vps/12345/spot',
      'GET /vps/12345/spot/interruptions?state=completed&limit=20&before=2026-12-10T10%3A00%3A00Z',
    ]);
  });

  it('sends no query when there are no options', async () => {
    const calls = mockFetch({ interruptions: [], next_before: null });
    await client().vps.spotInterruptions(1);
    await client().spot.listInterruptions();
    expect(routes(calls)).toEqual(['GET /vps/1/spot/interruptions', 'GET /spot/interruptions']);
  });

  it('lists organization interruptions with every filter', async () => {
    const calls = mockFetch({ interruptions: [], next_before: null });
    await client().spot.listInterruptions({
      state: 'cancelled', project_id: 7, vps_id: 9, since: '2026-12-01T00:00:00Z', limit: 200, before: '2026-12-10T00:00:00Z',
    });
    const u = new URL(calls[0].url);
    expect(u.pathname).toBe('/spot/interruptions');
    expect(Object.fromEntries(u.searchParams)).toEqual({
      state: 'cancelled', project_id: '7', vps_id: '9', since: '2026-12-01T00:00:00Z', limit: '200', before: '2026-12-10T00:00:00Z',
    });
  });

  it('reads the capacity', async () => {
    const calls = mockFetch({ generated_at: 'x', window_days: 30, plans: [] });
    const c = client();
    await c.spot.capacity();
    await c.spot.capacity({ location: 'Miami', plan_name: 'gp.small.spot' });
    expect(routes(calls)).toEqual(['GET /spot/capacity', 'GET /spot/capacity?location=Miami&plan_name=gp.small.spot']);
  });

  it('manages event rules', async () => {
    const calls = mockFetch({});
    const c = client();
    await c.spot.listEventRules();
    await c.spot.createEventRule({ name: 'failover', destination_uuid: 'd1', events: ['vps.spot.interruption_notice'], project_id: null });
    await c.spot.updateEventRule('r1', { enabled: false });
    await c.spot.deleteEventRule('r1');
    expect(routes(calls)).toEqual([
      'GET /spot/event-rules', 'POST /spot/event-rules', 'PUT /spot/event-rules/r1', 'DELETE /spot/event-rules/r1',
    ]);
    expect(calls[1].body).toEqual({ name: 'failover', destination_uuid: 'd1', events: ['vps.spot.interruption_notice'], project_id: null });
    expect(calls[2].body).toEqual({ enabled: false });
  });

  it('verifies a spot delivery with the storage signature and types the body', () => {
    const body = JSON.stringify({
      id: 'evt_6f1c2a0e8b1d4c639e1f0a5b7d3c9e11',
      type: 'vps.spot.interruption_notice',
      created_at: '2026-12-10T10:00:00Z',
      data: {
        vps_id: 12345, vps_name: 'worker-7', project_id: 7, plan_name: 'gp.small.spot', location: 'Miami', kubernetes: null,
        interruption: { ...notice, state: 'notified', completed_at: null },
      },
    });
    const ts = '1765360800';
    const sig = createHmac('sha256', 's3cret').update(`${ts}.${body}`).digest('hex');
    verifyStorageEventSignature('s3cret', ts, body, `v1=${sig}`, 300, 1765360800);
    expect(() => verifyStorageEventSignature('other', ts, body, `v1=${sig}`, 300, 1765360800)).toThrow();
    const ev = JSON.parse(body) as SpotEvent;
    if (ev.type === 'vps.spot.interruption_notice') expect(ev.data.interruption.action_at).toBe(notice.action_at);
    else throw new Error('wrong type');
  });

  it('propagates the 404 of a VPS that is not spot', async () => {
    global.fetch = jest.fn(async () =>
      new Response(JSON.stringify({ code: 'vps.spot.not_spot', message: 'VPS is not a spot instance' }), { status: 404 }),
    ) as unknown as typeof fetch;
    await expect(client().vps.spot(1)).rejects.toMatchObject({ statusCode: 404 });
  });

  it('does not send project_id, vps_id or since from vps.spotInterruptions', async () => {
    const calls = mockFetch({ interruptions: [], next_before: null });
    const opts = { state: 'notified', project_id: 9, vps_id: 3, since: '2026-12-01T00:00:00Z' } as any;
    await client().vps.spotInterruptions(1, opts);
    expect(routes(calls)).toEqual(['GET /vps/1/spot/interruptions?state=notified']);
  });

  it('returns next_before so the caller can paginate', async () => {
    const calls = mockFetch(
      { interruptions: [], next_before: '2026-12-09T00:00:00Z' },
      { interruptions: [], next_before: null },
    );
    const c = client();
    const page = await c.vps.spotInterruptions(1);
    expect(page.next_before).toBe('2026-12-09T00:00:00Z');
    await c.vps.spotInterruptions(1, { before: page.next_before! });
    expect(routes(calls)[1]).toBe('GET /vps/1/spot/interruptions?before=2026-12-09T00%3A00%3A00Z');
  });

  it('types spot on plans, kubernetes_worker, nullable project_id and the delivery block', async () => {
    mockFetch({ plans: {} });
    const plan: import('./types').VPSPlanOption = { plan_name: 'gp.small.spot', ram: 1, cpu: 1, storage: 1, bandwidth: 1, price_per_hour: 1, spot: true };
    const kplan: import('./types').KubernetesPlan = { id: 'p', name: 'n', cpu: 1, ram: 1, storage: 1, price_per_hour: 1, spot: true };
    const block: import('./types').VPSSpot = { interruption: null, interruption_risk: 'normal', kubernetes_worker: true };
    const ev = { id: 'e', type: 'vps.spot.interruption_risk', created_at: 'x', delivery: { id: 'd', attempt: 2 },
      data: { vps_id: 1, vps_name: 'v', project_id: null, plan_name: 'p', location: 'l', kubernetes: null, risk: { level: 'elevated', since: 's' } } } as SpotEvent;
    expect(plan.spot && kplan.spot && block.kubernetes_worker).toBe(true);
    expect(ev.delivery?.attempt).toBe(2);
    expect(ev.data.project_id).toBeNull();
  });
});
