import { CubePath, CubePathError } from './index';

function respondWith(responses: Response[]): { count: () => number } {
  let n = 0;
  global.fetch = jest.fn(async () => responses[Math.min(n++, responses.length - 1)]) as unknown as typeof fetch;
  return { count: () => n };
}

const client = (maxRetries = 3) =>
  new CubePath({ apiKey: 'k', baseURL: 'https://api.test', rateLimit: 1000, maxRetries, retryWaitMin: 1, retryWaitMax: 1 });

const limited = (retryAfter?: string) =>
  new Response(JSON.stringify({ detail: 'You can release at most 3 floating IPs per day' }), {
    status: 429,
    headers: retryAfter ? { 'Retry-After': retryAfter } : {},
  });

describe('rate limits and DNS ownership TXT', () => {
  afterEach(() => jest.restoreAllMocks());

  it('does not retry a long Retry-After and keeps the API message', async () => {
    const f = respondWith([limited('86400')]);
    const err = await client().dns.getZone('z').catch((e) => e);
    expect(err).toBeInstanceOf(CubePathError);
    expect(f.count()).toBe(1);
    expect(err.statusCode).toBe(429);
    expect(err.retryAfter).toBe(86400);
    expect(err.message).toContain('3 floating IPs per day');
  });

  it('honours a short Retry-After', async () => {
    jest.useFakeTimers();
    const f = respondWith([limited('2'), new Response(JSON.stringify({ uuid: 'z' }), { status: 200 })]);
    const p = client().dns.getZone('z');
    await jest.advanceTimersByTimeAsync(2000);
    expect((await p).uuid).toBe('z');
    expect(f.count()).toBe(2);
    jest.useRealTimers();
  });

  it('types the ownership TXT fields of a zone', async () => {
    respondWith([
      new Response(JSON.stringify({ uuid: 'z', verification_txt_name: '_cubepath-verify.example.com', verification_txt_value: 'abc' }), { status: 200 }),
    ]);
    const z = await client().dns.getZone('z');
    expect(z.verification_txt_name).toBe('_cubepath-verify.example.com');
    expect(z.verification_txt_value).toBe('abc');
  });
});
