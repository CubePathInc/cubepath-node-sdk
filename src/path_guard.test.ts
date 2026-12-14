import { CubePath } from './index';
import { HttpClient } from './client';
import { AIGatewayService } from './services/ai_gateway';

function mockFetch(): jest.Mock {
  const f = jest.fn(async () => new Response('{}', { status: 200 }));
  global.fetch = f as unknown as typeof fetch;
  return f;
}

const opts = { apiKey: 'k', baseURL: 'https://api.test', rateLimit: 1000, maxRetries: 0 };
const client = () => new CubePath(opts);
const rawHttp = () => new HttpClient(opts) as any;

describe('request path guard', () => {
  afterEach(() => jest.restoreAllMocks());

  it.each([
    '123e4567-e89b-12d3-a456-426614174000',
    'my.bucket',
    '10.0.0.0',
    'a%2Fb',
    'a%20b',
  ])('requests a path with the id %s', async (id) => {
    const f = mockFetch();
    await client().dns.getZone(id);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('passes a path with a query string and a CIDR path', async () => {
    const f = mockFetch();
    const http = rawHttp();
    await http.request('GET', '/a/b?x=1');
    await http.request('GET', '/a/b?');
    await http.request('GET', '/ddos/10.0.0.0/24');
    await http.request('GET', '/a/b', undefined, { x: '1' });
    expect(f).toHaveBeenCalledTimes(4);
  });

  it.each([
    '/cdn/zones/../organization',
    '/cdn/zones/%2e%2e/x',
    '/cdn/zones/%2E./x',
    '/cdn/zones/.%2e/x',
    '/cdn/zones/./x',
    '/a/b#c',
    '/a/b%23c',
    '/a\\b',
    '/a%5Cb',
    '/a%5cb',
    '/a b',
    '/a\nb',
    '/a%0Ab',
    '/a%00b',
    '/a%7Fb',
    'a/b',
    '',
  ])('rejects %j without sending a request', async (path) => {
    const f = mockFetch();
    const http = rawHttp();
    await expect(http.request('DELETE', path)).rejects.toThrow('invalid request path');
    expect(f).not.toHaveBeenCalled();
  });

  it('rejects a traversal id coming from a service method', async () => {
    const f = mockFetch();
    await expect(client().dns.getZone('../../organization')).rejects.toThrow('invalid request path');
    expect(f).not.toHaveBeenCalled();
  });

  it('guards the AI gateway helper', async () => {
    const f = mockFetch();
    const gw = new AIGatewayService(rawHttp(), opts) as any;
    await expect(gw.request('GET', '/models/../x')).rejects.toThrow('invalid request path');
    expect(f).not.toHaveBeenCalled();
  });
});
