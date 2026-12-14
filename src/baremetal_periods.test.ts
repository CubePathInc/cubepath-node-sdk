import { CubePath } from './index';

type Call = { url: string; method: string; headers: Record<string, string>; body?: any };

function mockFetch(response: unknown): Call[] {
  const calls: Call[] = [];
  global.fetch = jest.fn(async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({
      url: String(url),
      method: init?.method ?? 'GET',
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    return new Response(JSON.stringify(response), { status: 200 });
  }) as unknown as typeof fetch;
  return calls;
}

const client = () => new CubePath({ apiKey: 'k', baseURL: 'https://api.test', rateLimit: 1000, maxRetries: 0 });

const order = {
  detail: 'Order created, awaiting payment',
  status: 'awaiting_payment',
  payment_method: 'bank_transfer',
  task_id: 77,
  hostname: 'db',
  model: 'E-2388G',
  location: 'us-mia-1',
  billing_period: 'quarterly',
  period_months: 3,
  setup_fee: 0,
  period_price: 375.39,
  monthly_price: 129,
  addons_period: 0,
  addons_setup: 0,
  total: 375.39,
  currency: 'USD',
  invoice_number: 'INV-1',
  due_date: '2026-12-17',
  bank_info: { iban: 'ES00', reference: 'INV-1' },
};

const req = { model_name: 'E-2388G', location_name: 'us-mia-1', hostname: 'db', password: 'Passw0rd!x' };

describe('Baremetal billing periods', () => {
  afterEach(() => jest.restoreAllMocks());

  it('parses prices from the catalog', async () => {
    mockFetch({
      locations: [
        {
          location_name: 'us-mia-1',
          description: 'Miami',
          models: [
            {
              model_name: 'E-2388G',
              price: 129,
              discount_value: 0,
              discount_type: 'fixed',
              prices: [
                { period: 'monthly', months: 1, price: 129, setup_fee: 0, monthly_equivalent: 129, discount_percent: 0 },
                { period: 'quarterly', months: 3, price: 375.39, setup_fee: 0, monthly_equivalent: 125.13, discount_percent: 3 },
              ],
            },
          ],
        },
      ],
    });
    const res = await client().baremetal.listModels();
    const prices = res.locations[0].models[0].prices ?? [];
    expect(prices.map((p) => p.period)).toEqual(['monthly', 'quarterly']);
    expect(prices[1].months).toBe(3);
    expect(prices[1].discount_percent).toBe(3);
  });

  it('sends billing_period and payment_method in the deploy body', async () => {
    const calls = mockFetch({ task_id: '1' });
    await client().baremetal.deploy('p1', { ...req, billing_period: 'yearly', payment_method: 'card' });
    expect(calls[0].url).toBe('https://api.test/baremetal/deploy/p1');
    expect(calls[0].body.billing_period).toBe('yearly');
    expect(calls[0].body.payment_method).toBe('card');
    expect(calls[0].headers['Idempotency-Key']).toBeUndefined();
  });

  it('sends the given Idempotency-Key', async () => {
    const calls = mockFetch(order);
    await client().baremetal.deploy('p1', { ...req, payment_method: 'bank_transfer' }, { idempotencyKey: 'my-key' });
    expect(calls[0].headers['Idempotency-Key']).toBe('my-key');
  });

  it('generates an Idempotency-Key for bank transfer', async () => {
    const calls = mockFetch(order);
    const c = client();
    await c.baremetal.deploy('p1', { ...req, payment_method: 'bank_transfer' });
    await c.baremetal.deploy('p1', { ...req, payment_method: 'bank_transfer' });
    const k0 = calls[0].headers['Idempotency-Key'];
    expect(k0).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(calls[1].headers['Idempotency-Key']).not.toBe(k0);
  });

  it('parses the bank transfer answer', async () => {
    mockFetch(order);
    const res = await client().baremetal.deploy('p1', { ...req, payment_method: 'bank_transfer', billing_period: 'quarterly' });
    expect(res.task_id).toBe('77');
    expect(res.status).toBe('awaiting_payment');
    expect(res.invoice_number).toBe('INV-1');
    expect(res.due_date).toBe('2026-12-17');
    expect(res.total).toBe(375.39);
    expect(res.period_months).toBe(3);
    expect(res.bank_info).toEqual({ iban: 'ES00', reference: 'INV-1' });
  });
});
