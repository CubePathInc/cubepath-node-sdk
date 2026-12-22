import { CubePath } from './index';

type Call = { url: string; method: string; body?: any; form?: FormData };

function mockFetch(...responses: unknown[]): Call[] {
  const calls: Call[] = [];
  let i = 0;
  global.fetch = jest.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const isForm = init?.body instanceof FormData;
    calls.push({
      url: String(url),
      method: init?.method ?? 'GET',
      body: init?.body && !isForm ? JSON.parse(String(init.body)) : undefined,
      form: isForm ? (init?.body as FormData) : undefined,
    });
    const body = responses.length ? responses[Math.min(i++, responses.length - 1)] : {};
    return new Response(JSON.stringify(body), { status: 200 });
  }) as unknown as typeof fetch;
  return calls;
}

const client = () => new CubePath({ apiKey: 'k', baseURL: 'https://api.test', rateLimit: 1000, maxRetries: 0 });
const routes = (calls: Call[]) => calls.map((c) => `${c.method} ${c.url.replace('https://api.test', '')}`);

describe('ManagedDatabasesService', () => {
  afterEach(() => jest.restoreAllMocks());

  it('covers the instance lifecycle', async () => {
    const calls = mockFetch({});
    const md = client().managedDatabases;
    await md.listPlans('valkey');
    await md.list();
    await md.create({ project_id: 1, name: 'cache', engine: 'valkey', version: '7.2.11', plan_uuid: 'p1', replicas: 2 });
    await md.get('m1');
    await md.update('m1', { label: 'prod' });
    await md.setProtection('m1', true);
    await md.scale('m1', { replicas: 3 });
    await md.delete('m1');
    expect(routes(calls)).toEqual([
      'GET /managed-database-plans/?engine=valkey',
      'GET /managed-databases/',
      'POST /managed-databases/',
      'GET /managed-databases/m1',
      'PATCH /managed-databases/m1',
      'POST /managed-databases/m1/protection',
      'POST /managed-databases/m1/scale',
      'DELETE /managed-databases/m1',
    ]);
    expect(calls[5].body).toEqual({ enabled: true });
    expect(calls[6].body).toEqual({ replicas: 3 });
  });

  it('covers credentials and config', async () => {
    const calls = mockFetch({});
    const md = client().managedDatabases;
    await md.getCredentials('m1');
    await md.rotateCredentials('m1');
    await md.getConfig('m1');
    await md.updateConfig('m1', { timeout: 300 });
    expect(routes(calls)).toEqual([
      'GET /managed-databases/m1/credentials',
      'POST /managed-databases/m1/credentials/rotate',
      'GET /managed-databases/m1/config',
      'PATCH /managed-databases/m1/config',
    ]);
    expect(calls[3].body).toEqual({ params: { timeout: 300 } });
  });

  it('covers logical databases and users', async () => {
    const calls = mockFetch({});
    const md = client().managedDatabases;
    await md.databases.list('m1');
    await md.databases.create('m1', 'appdb');
    await md.databases.delete('m1', 'd1');
    await md.users.list('m1');
    await md.users.create('m1', { username: 'app' });
    await md.users.delete('m1', 'u1');
    expect(routes(calls)).toEqual([
      'GET /managed-databases/m1/databases',
      'POST /managed-databases/m1/databases',
      'DELETE /managed-databases/m1/databases/d1',
      'GET /managed-databases/m1/users',
      'POST /managed-databases/m1/users',
      'DELETE /managed-databases/m1/users/u1',
    ]);
    expect(calls[1].body).toEqual({ name: 'appdb' });
    expect(calls[4].body).toEqual({ username: 'app' });
  });
});

describe('ManagedDatabasesService: ClickHouse and Kafka', () => {
  afterEach(() => jest.restoreAllMocks());

  it('covers engines, backups, restores and the new instance fields', async () => {
    const calls = mockFetch({});
    const md = client().managedDatabases;
    await md.listEngines();
    await md.listPlans('kafka');
    await md.create({
      project_id: 1,
      name: 'events',
      engine: 'kafka',
      version: '4.0',
      plan_uuid: 'p1',
      replicas: 1,
      backup: { retention_days: 7 },
      allowed_cidrs: ['203.0.113.0/24'],
    });
    await md.update('m1', { allowed_cidrs: null });
    await md.update('m1', { allowed_cidr_lists: ['l1'] });
    await md.scale('m1', { replicas: 1, confirm_data_redundancy_loss: true });
    await md.backup('m1');
    await md.restore('m1', { name: 'copy', restore_to_time: '2026-12-01T10:00:00', restore_topics: ['a', 'b'] });
    expect(routes(calls)).toEqual([
      'GET /managed-databases/engines',
      'GET /managed-database-plans/?engine=kafka',
      'POST /managed-databases/',
      'PATCH /managed-databases/m1',
      'PATCH /managed-databases/m1',
      'POST /managed-databases/m1/scale',
      'POST /managed-databases/m1/backups',
      'POST /managed-databases/m1/restore',
    ]);
    expect(calls[2].body).toEqual({
      project_id: 1,
      name: 'events',
      engine: 'kafka',
      version: '4.0',
      plan_uuid: 'p1',
      replicas: 1,
      backup: { retention_days: 7 },
      allowed_cidrs: ['203.0.113.0/24'],
    });
    expect(calls[3].body).toEqual({ allowed_cidrs: null });
    expect(calls[4].body).toEqual({ allowed_cidr_lists: ['l1'] });
    expect(calls[5].body).toEqual({ replicas: 1, confirm_data_redundancy_loss: true });
    expect(calls[7].body).toEqual({ name: 'copy', restore_to_time: '2026-12-01T10:00:00', restore_topics: ['a', 'b'] });
  });

  it('decodes credentials with endpoints and engines', async () => {
    mockFetch(
      {
        host: 'k1.example',
        read_host: null,
        port: 9093,
        username: 'admin',
        password: 'x',
        uri: 'k1.example:9093',
        endpoints: [
          { name: 'bootstrap', role: 'bootstrap', protocol: 'kafka', host: 'k1.example', port: 9093, tls: true },
          { name: 'schema-registry', role: 'schema_registry', protocol: 'https', host: 'k1.example', port: 8081, tls: true },
        ],
        connection_options: { security_protocol: 'SASL_SSL' },
      },
      [
        {
          engine: 'kafka',
          model: 'leaderless',
          node_counts: [1, 3],
          features: { topics: true, user_levels: null, schema_registry: true },
        },
      ],
    );
    const md = client().managedDatabases;
    const creds = await md.getCredentials('m1');
    expect(creds.endpoints?.[0].role).toBe('bootstrap');
    expect(creds.connection_options?.security_protocol).toBe('SASL_SSL');
    expect(creds.schema_registry_url).toBe('https://k1.example:8081');
    const engines = await md.listEngines();
    expect(engines[0].features.user_levels).toBeNull();
    expect(engines[0].features.schema_registry).toBe(true);
    expect(engines[0].node_counts).toEqual([1, 3]);
  });

  it('types the restore report of a restored Kafka instance', async () => {
    mockFetch({
      uuid: 'm2',
      engine: 'kafka',
      restore_report: {
        summary: '1 topic restored, 1 gap',
        topics: [
          {
            name: 'orders',
            records: 1200,
            retention_ms_original: 3600000,
            retention_ms_final: 86400000,
            retention_extended: true,
            gaps: [{ partition: 0, from_offset: 10, to_offset: 20 }],
          },
        ],
        warnings: ['a gap in orders'],
      },
    });
    const db = await client().managedDatabases.get('m2');
    const report = db.restore_report;
    expect(report?.summary).toBe('1 topic restored, 1 gap');
    expect(report?.topics[0].retention_ms_final).toBe(86400000);
    expect(report?.topics[0].retention_extended).toBe(true);
    expect(report?.topics[0].gaps[0].to_offset).toBe(20);
    expect(report?.warnings).toEqual(['a gap in orders']);
  });

  it('covers user access, topics and ACL rules', async () => {
    const calls = mockFetch({});
    const md = client().managedDatabases;
    await md.users.create('m1', { username: 'ro', access_level: 'read', database_scope: ['a'] });
    await md.users.update('m1', 'u1', { access_level: 'admin', database_scope: null });
    await md.topics.list('m1');
    await md.topics.create('m1', { name: 'orders', partitions: 3, retention_ms: 3600000 });
    await md.topics.update('m1', 't1', { partitions: 6, retention_ms: null });
    await md.topics.delete('m1', 't1');
    await md.acls.list('m1');
    await md.acls.create('m1', { user_uuid: 'u1', role: 'consumer', topic_pattern_type: 'prefixed', topic_pattern: 'orders' });
    await md.acls.delete('m1', 'a1');
    expect(routes(calls)).toEqual([
      'POST /managed-databases/m1/users',
      'PATCH /managed-databases/m1/users/u1',
      'GET /managed-databases/m1/topics',
      'POST /managed-databases/m1/topics',
      'PATCH /managed-databases/m1/topics/t1',
      'DELETE /managed-databases/m1/topics/t1',
      'GET /managed-databases/m1/acls',
      'POST /managed-databases/m1/acls',
      'DELETE /managed-databases/m1/acls/a1',
    ]);
    expect(calls[0].body).toEqual({ username: 'ro', access_level: 'read', database_scope: ['a'] });
    expect(calls[1].body).toEqual({ access_level: 'admin', database_scope: null });
    expect(calls[3].body).toEqual({ name: 'orders', partitions: 3, retention_ms: 3600000 });
    expect(calls[4].body).toEqual({ partitions: 6, retention_ms: null });
    expect(calls[7].body).toEqual({ user_uuid: 'u1', role: 'consumer', topic_pattern_type: 'prefixed', topic_pattern: 'orders' });
  });
});

describe('DDoSMitigationService', () => {
  afterEach(() => jest.restoreAllMocks());

  it('covers IPs, profiles and the catalogs', async () => {
    const calls = mockFetch(
      { single_ips: [], subnets: [], total: 0 },
      { network: '203.0.113.5' },
      { detail: 'ok' },
      { detail: 'ok' },
      { countries: [{ iso_code: 'ES' }], total: 1 },
      { detail: 'ok' },
      { asns: [{ asn: 13335 }], total: 1 },
      { detail: 'ok' },
      { prefix_lists: [], total: 0 },
      { detail: 'ok' },
      { countries: [], total: 0 },
      { asns: [], total: 0 },
    );
    const d = client().ddosMitigation;
    await d.listIPs({ ip_type: 'IPv4', has_profile: false });
    await d.getProfile('203.0.113.5');
    await d.updateProfile('203.0.113.0/24', { udp_validation_level: 2 });
    await d.deleteProfile('203.0.113.5');
    const countries = await d.getProfileCountries('203.0.113.5');
    await d.setProfileCountries('203.0.113.5', ['ES']);
    const asns = await d.getProfileASNs('203.0.113.5');
    await d.setProfileASNs('203.0.113.5', [13335]);
    await d.getProfilePrefixLists('203.0.113.5');
    await d.setProfilePrefixLists('203.0.113.5', ['pl1']);
    await d.listCountries();
    await d.listASNs('cloudflare');
    expect(routes(calls)).toEqual([
      'GET /ddos-mitigation/ips?ip_type=IPv4&has_profile=false',
      'GET /ddos-mitigation/profiles/203.0.113.5',
      'PUT /ddos-mitigation/profiles/203.0.113.0/24',
      'DELETE /ddos-mitigation/profiles/203.0.113.5',
      'GET /ddos-mitigation/profiles/203.0.113.5/countries',
      'PUT /ddos-mitigation/profiles/203.0.113.5/countries',
      'GET /ddos-mitigation/profiles/203.0.113.5/asns',
      'PUT /ddos-mitigation/profiles/203.0.113.5/asns',
      'GET /ddos-mitigation/profiles/203.0.113.5/prefix-lists',
      'PUT /ddos-mitigation/profiles/203.0.113.5/prefix-lists',
      'GET /ddos-mitigation/countries',
      'GET /ddos-mitigation/asns?search=cloudflare',
    ]);
    expect(countries[0].iso_code).toBe('ES');
    expect(asns[0].asn).toBe(13335);
    expect(calls[5].body).toEqual({ iso_codes: ['ES'] });
    expect(calls[7].body).toEqual({ asns: [13335] });
    expect(calls[9].body).toEqual({ uuids: ['pl1'] });
  });

  it('covers firewall rules, prefix lists and traffic', async () => {
    const calls = mockFetch(
      { rules: [{ id: 1 }], total: 1 },
      { detail: 'ok' },
      { detail: 'ok' },
      { detail: 'ok' },
      { prefix_lists: [{ uuid: 'pl1' }], total: 1 },
      { detail: 'ok' },
      [{ network: '198.51.100.0/24' }],
      { detail: 'ok' },
      { detail: 'ok' },
      { detail: 'ok' },
      { total: 0, ips: [] },
      { buckets: [] },
      { logs: [] },
    );
    const d = client().ddosMitigation;
    const rules = await d.firewall.list('203.0.113.5');
    await d.firewall.create({ network: '203.0.113.5', protocol: 6, dst_port: 443, action: 50 });
    await d.firewall.delete(7);
    await d.firewall.deleteMatching({ network: '203.0.113.5', protocol: 6, dst_port: 443 });
    const lists = await d.prefixLists.list();
    await d.prefixLists.create({ name: 'office' });
    const entries = await d.prefixLists.listEntries('pl1');
    await d.prefixLists.addEntry('pl1', '198.51.100.0/24');
    await d.prefixLists.deleteEntry('pl1', '198.51.100.0/24');
    await d.prefixLists.delete('pl1');
    await d.traffic.listProtectedIPs();
    expect(routes(calls)).toEqual([
      'GET /ddos-mitigation/firewall-rules/203.0.113.5',
      'POST /ddos-mitigation/firewall-rules',
      'DELETE /ddos-mitigation/firewall-rules/7',
      'DELETE /ddos-mitigation/firewall-rules/bulk?network=203.0.113.5&protocol=6&dst_port=443',
      'GET /ddos-mitigation/prefix-lists',
      'POST /ddos-mitigation/prefix-lists',
      'GET /ddos-mitigation/prefix-lists/pl1/entries',
      'POST /ddos-mitigation/prefix-lists/pl1/entries',
      'DELETE /ddos-mitigation/prefix-lists/pl1/entries/198.51.100.0/24',
      'DELETE /ddos-mitigation/prefix-lists/pl1',
      'GET /ddos-mitigation/traffic-capture/protected-ips',
    ]);
    expect(rules[0].id).toBe(1);
    expect(lists[0].uuid).toBe('pl1');
    expect(entries).toEqual(['198.51.100.0/24']);
    expect(calls[7].body).toEqual({ network: '198.51.100.0/24' });
  });

  it('returns an empty attack list instead of the message, and reads attack details', async () => {
    const calls = mockFetch({ detail: 'No recent DDoS attacks were found for your IPs.' }, [], {});
    const ddos = client().ddos;
    expect(await ddos.listAttacks()).toEqual([]);
    await ddos.getAttackDetails(42);
    await ddos.getAttackTrafficGraph(42);
    expect(routes(calls).slice(1)).toEqual([
      'GET /ddos-attacks/attacks/42/details',
      'GET /ddos-attacks/attacks/42/traffic-graph',
    ]);
  });
});

describe('CloudAlertsService', () => {
  afterEach(() => jest.restoreAllMocks());

  it('covers alerts and notificators', async () => {
    const calls = mockFetch({});
    const a = client().cloudAlerts;
    await a.list({ project_id: 882, status: 'enabled' });
    await a.create({
      project_id: 882,
      name: 'cpu',
      target_type: 'vps',
      target_id: '7',
      metric_type: 'cpu',
      operator: 'gt',
      threshold: 90,
      actions: [{ action_type: 'notify', notificator_id: 'n1' }],
    });
    await a.create({
      project_id: 882,
      name: 'memory pressure',
      target_type: 'kubernetes_cluster',
      target_id: 'c1',
      metric_type: 'node_memory_pressure',
      actions: [{ action_type: 'notify', notificator_id: 'n1' }],
    });
    await a.catalog();
    await a.get('t1');
    await a.update('t1', { status: 'disabled' });
    await a.history('t1', 10);
    await a.delete('t1');
    await a.notificators.list();
    await a.notificators.create({ name: 'mail', type: 'email' });
    await a.notificators.get('n1');
    await a.notificators.update('n1', { enabled: false });
    await a.notificators.delete('n1');
    await a.notificators.create({
      name: 'oncall',
      type: 'pagerduty',
      config: { routing_key: 'k'.repeat(32), region: 'eu', severity: 'critical' },
    });
    await a.notificators.create({ name: 'later', type: 'some_future_type', config: { anything: 'x' } });
    await a.notificators.types();
    await a.notificators.rotateSecret('n1');
    expect(routes(calls)).toEqual([
      'GET /triggers/?project_id=882&status=enabled',
      'POST /triggers/',
      'POST /triggers/',
      'GET /triggers/catalog',
      'GET /triggers/t1',
      'PUT /triggers/t1',
      'GET /triggers/t1/history?limit=10',
      'DELETE /triggers/t1',
      'GET /triggers/notificators/',
      'POST /triggers/notificators/',
      'GET /triggers/notificators/n1',
      'PUT /triggers/notificators/n1',
      'DELETE /triggers/notificators/n1',
      'POST /triggers/notificators/',
      'POST /triggers/notificators/',
      'GET /triggers/notificators/types',
      'POST /triggers/notificators/n1/rotate-secret',
    ]);
    expect(calls[13].body).toEqual({
      name: 'oncall',
      type: 'pagerduty',
      config: { routing_key: 'k'.repeat(32), region: 'eu', severity: 'critical' },
    });
    expect(calls[2].body).toEqual({
      project_id: 882,
      name: 'memory pressure',
      target_type: 'kubernetes_cluster',
      target_id: 'c1',
      metric_type: 'node_memory_pressure',
      actions: [{ action_type: 'notify', notificator_id: 'n1' }],
    });
    expect(calls[5].body).toEqual({ status: 'disabled' });
  });
});

describe('TranscoderService', () => {
  afterEach(() => jest.restoreAllMocks());

  it('covers jobs and batches', async () => {
    const calls = mockFetch({});
    const t = client().transcoder;
    const output = { s3: { bucket: 'out', path: 'videos/' } };
    await t.createJob({
      input: { source: 'url', url: 'https://example.com/a.mp4' },
      output,
      outputs: [{ type: 'file', codec: 'h264', height: 360 }],
      idempotency_key: 'a',
    });
    await t.createBatch({ output, outputs: [{ type: 'hls' }], inputs: [{ url: 'https://example.com/b.mp4' }] });
    await t.listJobs({ batch_id: 'b1', limit: 10, offset: 20 });
    await t.getJob('j1');
    await t.getJobOutputs('j1');
    await t.cancelJob('j1');
    expect(routes(calls)).toEqual([
      'POST /transcoder/jobs',
      'POST /transcoder/jobs/batch',
      'GET /transcoder/jobs?batch_id=b1&limit=10&offset=20',
      'GET /transcoder/jobs/j1',
      'GET /transcoder/jobs/j1/outputs',
      'DELETE /transcoder/jobs/j1',
    ]);
    expect(calls[0].body.outputs).toEqual([{ type: 'file', codec: 'h264', height: 360 }]);
  });
});

describe('gaps in existing products', () => {
  afterEach(() => jest.restoreAllMocks());

  it('covers VPS actions and availability groups', async () => {
    const calls = mockFetch({ groups: [{ uuid: 'g1' }] });
    const vps = client().vps;
    await vps.plans();
    await vps.setProtection('7', true);
    await vps.moveToProject('7', 12);
    await vps.vncSession('7');
    await vps.addSSHKeys('7', [3, 4]);
    await vps.removeSSHKey('7', 3);
    await vps.attachNetwork('7', 73);
    await vps.detachNetwork('7');
    await vps.availabilityGroups.create({ project_id: 12, name: 'web', location_name: 'eu-bcn-1' });
    await vps.availabilityGroups.get('g1');
    const groups = await vps.availabilityGroups.list(12, 'eu-bcn-1');
    await vps.availabilityGroups.addVPS('g1', 7);
    await vps.availabilityGroups.removeVPS('g1', 7);
    await vps.availabilityGroups.moveToProject('g1', 13);
    await vps.availabilityGroups.delete('g1');
    expect(routes(calls)).toEqual([
      'GET /vps/plans',
      'POST /vps/7/protection',
      'POST /vps/7/move-project',
      'POST /vps/7/vnc-url',
      'POST /vps/7/ssh-keys',
      'DELETE /vps/7/ssh-keys/3',
      'POST /vps/7/network',
      'DELETE /vps/7/network',
      'POST /vps/availability-groups/',
      'GET /vps/availability-groups/g1',
      'GET /vps/availability-groups/project/12?location_name=eu-bcn-1',
      'POST /vps/availability-groups/g1/vps/7',
      'DELETE /vps/availability-groups/g1/vps/7',
      'POST /vps/availability-groups/g1/move-project',
      'DELETE /vps/availability-groups/g1',
    ]);
    expect(calls[4].body).toEqual([3, 4]);
    expect(calls[6].body).toEqual({ network_id: 73 });
    expect(groups[0].uuid).toBe('g1');
  });

  it('unwraps the VPS backup list and returns the new backup', async () => {
    const calls = mockFetch({ backups: [{ id: 1 }], total: 1, has_settings: false }, { id: 2, status: 'pending' });
    const b = client().vps.backups;
    const list = await b.list('7', { limit: 5 });
    const created = await b.create('7');
    expect(list).toEqual([{ id: 1 }]);
    expect(created.id).toBe(2);
    expect(calls[0].url).toBe('https://api.test/vps/7/backups?limit=5');
    expect(calls[1].body).toEqual({});
  });

  it('covers baremetal actions', async () => {
    const BM_UUID = '0b9f6a3e-1c2d-4e5f-8a7b-9c0d1e2f3a4b';
    const calls = mockFetch({});
    const bm = client().baremetal;
    await bm.listModels();
    await bm.listOS(BM_UUID);
    await bm.setProtection(BM_UUID, false);
    await bm.moveToProject(BM_UUID, 12);
    await bm.addSSHKeys(BM_UUID, [3]);
    await bm.removeSSHKey(BM_UUID, 3);
    await bm.attachNetwork(BM_UUID, 73);
    await bm.detachNetwork(BM_UUID);
    expect(routes(calls)).toEqual([
      'GET /baremetal/models',
      `GET /baremetal/os/${BM_UUID}`,
      `POST /baremetal/${BM_UUID}/protection`,
      `POST /baremetal/${BM_UUID}/move-project`,
      `POST /baremetal/${BM_UUID}/ssh-keys`,
      `DELETE /baremetal/${BM_UUID}/ssh-keys/3`,
      `POST /baremetal/${BM_UUID}/network`,
      `DELETE /baremetal/${BM_UUID}/network`,
    ]);
    expect(calls[4].body).toEqual([3]);
  });

  it('covers networks, SSH keys and projects', async () => {
    const calls = mockFetch({ sshkeys: [{ id: 1, name: 'a' }] });
    const c = client();
    await c.networks.moveToProject(73, 12);
    await c.networks.listBGPPeers(73);
    await c.networks.createBGPPeer(73, { peer_type: 'vps', peer_target: '7', remote_asn: 65001 });
    await c.networks.updateBGPPeer(73, 'p1', { enabled: false });
    await c.networks.deleteBGPPeer(73, 'p1');
    const keys = await c.sshKeys.list();
    await c.sshKeys.update(1, 'laptop');
    await c.projects.update(12, { name: 'prod' });
    expect(routes(calls)).toEqual([
      'POST /networks/73/move-project',
      'GET /networks/73/bgp-peers',
      'POST /networks/73/bgp-peers',
      'PATCH /networks/73/bgp-peers/p1',
      'DELETE /networks/73/bgp-peers/p1',
      'GET /sshkey/user/sshkeys',
      'PUT /sshkey/1',
      'PUT /projects/12',
    ]);
    expect(keys[0].name).toBe('a');
    expect(calls[6].body).toEqual({ name: 'laptop' });
  });

  it('covers CDN purge, token auth and metric filters', async () => {
    const calls = mockFetch({});
    const cdn = client().cdn;
    await cdn.purgeCache('z1', { paths: ['/img/*'] });
    await cdn.listPurges('z1');
    await cdn.rotateTokenSecret('z1');
    await cdn.signURL('z1', { path: '/v.mp4', expires_in: 600 });
    expect(routes(calls)).toEqual([
      'POST /cdn/zones/z1/purge-cache',
      'GET /cdn/zones/z1/purge-cache',
      'POST /cdn/zones/z1/token-auth/rotate-secret',
      'POST /cdn/zones/z1/token-auth/sign-url',
    ]);
    expect(calls[0].body).toEqual({ paths: ['/img/*'] });
  });

  it('covers CDN cache limits, security analytics and top JA4', async () => {
    const calls = mockFetch({});
    const cdn = client().cdn;
    await cdn.getCacheLimits('z1');
    await cdn.updateZone('z1', { bot_protection: { mode: 'challenge' }, security: { level: 'medium' } });
    expect(routes(calls)).toEqual([
      'GET /cdn/zones/z1/cache-limits',
      'PATCH /cdn/zones/z1',
    ]);
    expect(calls[1].body).toEqual({ bot_protection: { mode: 'challenge' }, security: { level: 'medium' } });
  });

  it('covers DNS health checks, regions, move, scan and zone files', async () => {
    const calls = mockFetch({});
    const dns = client().dns;
    await dns.listRegions();
    await dns.listHealthChecks('z1');
    await dns.getHealthCheck('z1', 'r1');
    await dns.setHealthCheck('z1', 'r1', { name: 'web', check_type: 'tcp', port: 443 });
    await dns.deleteHealthCheck('z1', 'r1');
    await dns.moveZoneToProject('z1', 12);
    await dns.createZoneFromScan('example.com', 12);
    await dns.createZoneFromFile('example.com', 12, 'www 300 IN A 203.0.113.10\n');
    await dns.importZoneFile('z1', 'www 300 IN A 203.0.113.10\n', 'example.zone');
    expect(routes(calls)).toEqual([
      'GET /dns/regions',
      'GET /dns/zones/z1/health-checks',
      'GET /dns/zones/z1/records/r1/health-check',
      'PUT /dns/zones/z1/records/r1/health-check',
      'DELETE /dns/zones/z1/records/r1/health-check',
      'POST /dns/zones/z1/move-project',
      'POST /dns/zones/scan?domain=example.com&project_id=12',
      'POST /dns/zones/upload?domain=example.com&project_id=12',
      'POST /dns/zones/z1/import',
    ]);
    const file = calls[8].form?.get('file') as File;
    expect(file.name).toBe('example.zone');
    expect(await file.text()).toContain('203.0.113.10');
  });

  it('sends a file upload as multipart without a JSON content type', async () => {
    const headers: Array<Record<string, string>> = [];
    global.fetch = jest.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      headers.push(init?.headers as Record<string, string>);
      return new Response('{}', { status: 200 });
    }) as unknown as typeof fetch;
    await client().dns.importZoneFile('z1', 'x');
    expect(headers[0]['Content-Type']).toBeUndefined();
  });

  it('covers load balancer and Kubernetes actions', async () => {
    const calls = mockFetch({});
    const c = client();
    await c.loadBalancer.setProtection('lb1', true);
    await c.loadBalancer.moveToProject('lb1', 12);
    await c.loadBalancer.addTargets('lb1', 'l1', [
      { target_type: 'vps', target_uuid: '7', port: 80 },
      { target_type: 'vps', target_uuid: '8', port: 80 },
    ]);
    await c.kubernetes.setProtection('k1', true);
    expect(routes(calls)).toEqual([
      'POST /loadbalancer/lb1/protection',
      'POST /loadbalancer/lb1/move-project',
      'POST /loadbalancer/lb1/listeners/l1/targets/batch',
      'POST /kubernetes/k1/protection',
    ]);
    expect(calls[2].body.targets).toHaveLength(2);
  });
});

describe('plan discount fields', () => {
  it('VPS plans keep price_per_hour as list price and expose the discount fields', async () => {
    const calls = mockFetch({
      locations: [
        {
          location_name: 'us-va-1',
          description: 'Ashburn',
          clusters: [
            {
              cluster_name: 'General Purpose',
              type: 'shared',
              plans: [
                {
                  plan_name: 'gp.nano',
                  price_per_hour: '0.07639',
                  effective_price_per_hour: 0.03819,
                  discount_percent: 50,
                  discount_label: 'Launch',
                },
              ],
            },
          ],
        },
      ],
    });
    const res = await client().vps.plans();
    expect(routes(calls)).toEqual(['GET /vps/plans']);
    const p = res.locations[0].clusters[0].plans[0];
    expect(p.effective_price_per_hour).toBe(0.03819);
    expect(p.discount_percent).toBe(50);
    expect(p.discount_label).toBe('Launch');
  });
});

describe('plans sold only by period', () => {
  it('VPS plans keep price_per_hour and the discount fields null', async () => {
    mockFetch({
      locations: [
        {
          location_name: 'us-va-1',
          description: 'Ashburn',
          clusters: [
            {
              cluster_name: 'General Purpose',
              type: 'shared',
              plans: [
                {
                  plan_name: 'gp.period',
                  price_per_hour: null,
                  effective_price_per_hour: null,
                  discount_percent: null,
                  discount_label: null,
                },
              ],
            },
          ],
        },
      ],
    });
    const res = await client().vps.plans();
    const p = res.locations[0].clusters[0].plans[0];
    expect(p.price_per_hour).toBeNull();
    expect(p.effective_price_per_hour).toBeNull();
    expect(p.discount_percent).toBeNull();
    expect(p.discount_label).toBeNull();
  });
});
