import { CubePath, CubePathError } from './index';

type Reply = { status?: number; body: unknown; limited?: boolean };

function mockFetch(...replies: Reply[]): string[] {
  const urls: string[] = [];
  let i = 0;
  global.fetch = jest.fn(async (url: string | URL | Request) => {
    urls.push(String(url));
    const r = replies[Math.min(i++, replies.length - 1)];
    return new Response(JSON.stringify(r.body), {
      status: r.status ?? 200,
      headers: r.limited ? { 'X-CubePath-Limited': 'projects' } : {},
    });
  }) as unknown as typeof fetch;
  return urls;
}

const client = () => new CubePath({ apiKey: 'k', baseURL: 'https://api.test', rateLimit: 1000, maxRetries: 0 });

describe('Tokens limited to projects', () => {
  afterEach(() => jest.restoreAllMocks());

  it('notes the header on an error answer and keeps it', async () => {
    mockFetch({ status: 403, body: { detail: 'no' }, limited: true }, { body: [] });
    const c = client();
    expect(c.limited).toBe(false);
    const err = await c.floatingIPs.list().catch((e) => e);
    expect(CubePathError.isForbidden(err)).toBe(true);
    expect(CubePathError.isNotFound(err)).toBe(false);
    expect(c.limited).toBe(true);
    await c.projects.list();
    expect(c.limited).toBe(true);
  });

  it('is not limited without the header', async () => {
    mockFetch({ body: [] });
    const c = client();
    await c.projects.list();
    expect(c.limited).toBe(false);
  });

  it.each([false, true])('get of vps, baremetal and project is a typed 404 (limited=%s)', async (limited) => {
    mockFetch({ body: [], limited });
    const c = client();
    await c.projects.list();
    for (const call of [() => c.vps.get('7'), () => c.projects.get('7'), () => c.baremetal.get('6f1c2a0e-8b1d-4c63-9e1f-0a5b7d3c9e11')]) {
      const err = await call().catch((e: unknown) => e);
      expect(CubePathError.isNotFound(err)).toBe(true);
      expect((err as CubePathError).message).toMatch(/not found$/);
      expect(((err as CubePathError).detail ?? '').includes('outside the projects')).toBe(limited);
    }
  });

  it('reads the project access of the account', async () => {
    const urls = mockFetch({
      limited: true,
      body: {
        id: 3,
        username: 'u',
        email: 'u@example.com',
        role: 'collaborator',
        active_organization_id: 9,
        project_access: {
          mode: 'selected',
          projects: [{ id: 5, name: 'web', role: 'editor' }],
          token_limited: true,
          may_spend: false,
        },
      },
    });
    const c = client();
    const me = await c.account.me();
    expect(urls).toEqual(['https://api.test/account/me']);
    expect(me.project_access?.mode).toBe('selected');
    expect(me.project_access?.projects[0].role).toBe('editor');
    expect(me.project_access?.token_limited).toBe(true);
    expect(c.limited).toBe(true);
  });
});
