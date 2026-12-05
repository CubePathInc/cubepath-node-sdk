import { CubePath } from './index';

type Call = { url: string; method: string; body?: any };

function mockFetch(status: number, responseBody: unknown = {}): Call[] {
  const calls: Call[] = [];
  global.fetch = jest.fn(async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({
      url: String(url),
      method: init?.method ?? 'GET',
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    return new Response(JSON.stringify(responseBody), { status });
  }) as unknown as typeof fetch;
  return calls;
}

const client = () =>
  new CubePath({ apiKey: 'test-key', baseURL: 'https://api.test', rateLimit: 1000, maxRetries: 0 });

describe('Kubernetes kubeconfig regeneration', () => {
  afterEach(() => jest.restoreAllMocks());

  it('POSTs without a body and returns the typed result', async () => {
    const calls = mockFetch(202, { detail: 'Kubeconfig regeneration started', mode: 'regenerate', base_generation: 3 });
    const r = await client().kubernetes.regenerateKubeconfig('k1');
    expect(calls).toHaveLength(1);
    expect(calls[0].method).toBe('POST');
    expect(calls[0].url).toBe('https://api.test/kubernetes/k1/kubeconfig/regenerate');
    expect(calls[0].body).toBeUndefined();
    expect(r).toEqual({ detail: 'Kubeconfig regeneration started', mode: 'regenerate', base_generation: 3 });
  });

  it('reads credential from the cluster detail', async () => {
    mockFetch(200, {
      uuid: 'k1',
      credential: { generation: 4, issued_at: null, expires_at: null, regenerating: false, revoke_pending: true, legacy_valid_until: null },
    });
    const c = await client().kubernetes.get('k1');
    expect(c.credential?.generation).toBe(4);
    expect(c.credential?.revoke_pending).toBe(true);
  });

  it('surfaces the cooldown as a rate-limit error', async () => {
    mockFetch(429, { detail: 'Cooldown' });
    await expect(client().kubernetes.regenerateKubeconfig('k1')).rejects.toMatchObject({ statusCode: 429 });
  });

  it('is never retried, even with the default maxRetries', async () => {
    for (const status of [429, 503]) {
      const calls = mockFetch(status, { detail: 'x' });
      const c = new CubePath({ apiKey: 'test-key', baseURL: 'https://api.test', rateLimit: 1000 });
      await expect(c.kubernetes.regenerateKubeconfig('k1')).rejects.toMatchObject({ statusCode: status });
      expect(calls).toHaveLength(1);
    }
  });
});
