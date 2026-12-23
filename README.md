# CubePath Node.js SDK

Official Node.js/TypeScript SDK for the [CubePath](https://cubepath.com) Cloud API.

[![CI](https://github.com/CubePathInc/cubepath-node-sdk/actions/workflows/ci.yml/badge.svg)](https://github.com/CubePathInc/cubepath-node-sdk/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@cubepath/sdk)](https://www.npmjs.com/package/@cubepath/sdk)

## Installation

```bash
npm install @cubepath/sdk
```

## Quick Start

```typescript
import { CubePath } from '@cubepath/sdk';

const client = new CubePath({
  apiKey: process.env.CUBEPATH_API_KEY!,
});

// List all projects
const projects = await client.projects.list();
console.log(projects);
```

## Authentication

All API requests require a Bearer token. Pass your API key when creating the client:

```typescript
const client = new CubePath({
  apiKey: 'your-api-key',
});
```

## Configuration

| Option | Default | Description |
|--------|---------|-------------|
| `apiKey` | *required* | API key for authentication |
| `baseURL` | `https://api.cubepath.com` | API base URL |
| `userAgent` | `cubepath-node-sdk/<version>` | Custom User-Agent header |
| `maxRetries` | `3` | Maximum retry attempts on 429/5xx |
| `retryWaitMin` | `1000` | Minimum retry wait (ms) |
| `retryWaitMax` | `30000` | Maximum retry wait (ms) |
| `rateLimit` | `10` | Max requests per second |
| `timeout` | `30000` | Request timeout (ms) |

The client automatically retries on `429` (rate limited) and `5xx` (server error) responses with exponential backoff and jitter.

Every request, REST and GraphQL, carries the `Authorization: Bearer` token, the `User-Agent` and an `X-CubePath-Client: cubepath-node-sdk/<version>` header (the header stays when you set your own `userAgent`).

## GraphQL

Reads of analytics and metrics go through `POST /graphql` with the same client, token, headers and retries. The methods keep their names, parameters and return values; only the transport changed:

| Method | GraphQL field |
|--------|---------------|
| `cdn.getMetrics(zone, type, params)` and `cdn.topJa4` | `cdnSummary`, `cdnRequests`, `cdnBandwidth`, `cdnBandwidthByRegion`, `cdnCache`, `cdnStatusCodes`, `cdnStatusSeries`, `cdnTop*`, `cdnBlocked`, `cdnPops`, `cdnFileExtensions`, `cdnLatency`, `cdnLatencySeries`, `cdnOrigin*` |
| `cdn.securityAnalytics`, `cdn.securityTimeline` | `cdnSecurityTop` (`displayLabel` by `rule` and `reason`, `resolvedRule` by `rule`), `cdnSecurityTimeline` |
| `ddosMitigation.traffic.capture`, `.stats` | `ddosTrafficCapture`, `ddosTrafficStats` |
| `kubernetes.getMetrics`, `.getNodeMetrics` | `kubernetesCluster { metrics, nodes { metrics } }` |
| `managedDatabases.getMetrics` | `managedDatabase { metrics }` (`time_range` is one of `1h 3h 6h 12h 24h 3d 7d 30d`, another value is a 400 without a request; an unknown metric name is a 400 from the server; with the metrics store down it is a 503 where REST answered empty series; the answer now carries `step`) |
| `objectStorage.listEventDeliveries`, `.getUsage` | `objectStorageEventDeliveries`, `objectStorageUsage` |

A GraphQL error is thrown as a `CubePathError` with the status the REST route used: `BAD_USER_INPUT` 400, `UNAUTHENTICATED` 401, `FORBIDDEN` 403, `NOT_FOUND` 404, `RATE_LIMITED` 429 (retried like a 429; `retryAfter` in seconds), `METRICS_UNAVAILABLE` 503, `INTERNAL_ERROR` 500. `err.code` and `err.reason` carry `extensions.code` and `extensions.reason`. There is no fallback to the REST routes.

What the REST answers had and GraphQL does not give back, so the SDK leaves it out: `domain` (you know the zone), `from`/`to` of the metric series (you know the window you asked for; `summary` still has them), `retention_days` and `visitor_data_visible` of `securityAnalytics`, and the `origin_uuid`, `origin_name`, `enabled`, `is_backup`, `priority`, `weight` and `health_*` fields of `origin-servers`, which are `null` (read the origins with `cdn.listOrigins`). `getMetrics` takes the metric types of the `CDNMetricType` union, `waf` and `waf/events` included (`waf/events` takes `limit` and `min_score`; `client_ip` is null without the `cdn_visitors:view` permission). `ddosMitigation.traffic.capture` accepts up to 20000 rows (`limit`), `listEventDeliveries` resolves `bucket_name` with one `listBuckets` call per page, the `label` of `securityAnalytics` by `rule` and by `reason` is the `displayLabel` the service works out as the REST route did (by `rule` the name of the rule of the zone or of the protection of the platform, such as "Under attack", and the key when it has none; by `reason` the readable name of four reasons; by the other dimensions it is the `label` of the field, which REST kept as it was: the organization by `asn`, else the key), in the same single request, and `rule_uuid` is sent as the four matcher names the edge writes, and `getMetrics(zone, 'summary', { compare: 'previous_period' })` adds `previous` and `delta`. `getNodeMetrics` reads every node of the cluster in one request (the schema has no way to ask for one node): with more than 8 nodes, 3h to 30d is refused with a 400 `QUERY_TOO_COMPLEX` and 1h still answers; with more than 22 nodes every range is refused. A failed or suspended server of another node does not fail it.

`securityAnalytics` by `rule` and by `reason` needs a GraphQL service whose `CdnSecurityTopRow` has `displayLabel` (and, by `rule`, `resolvedRule`): one without them refuses the query with a 400 `GRAPHQL_VALIDATION_FAILED`. By the other seven dimensions the query asks for neither, so it is answered by any version of the service. By `rule` the query also asks for `resolvedRule` (the rule of the row: `customer`, `system` or `unknown`, with its uuid, name and type), but the answer keeps the shape of the REST route, which had only the label.

Two differences from the REST answers stay. `getMetrics` of `requests`, `bandwidth` (by time and by region) and `status-series` also returns `period_minutes`, which those REST routes no longer send (an extra key). An unknown `rule_uuid` in `securityAnalytics` or `securityTimeline` matches no event, so the answer counts nothing, where REST answered 404: the GraphQL filter takes the matcher names and does not look the rule up.

## Services

### Projects

```typescript
// Create a project
const project = await client.projects.create({
  name: 'my-project',
  description: 'Production workloads',
});

// List projects
const projects = await client.projects.list();

// Rename a project
await client.projects.update(project.id, { name: 'production' });

// Delete a project
await client.projects.delete(project.id);
```

### SSH Keys

```typescript
// Add an SSH key
const key = await client.sshKeys.create({
  name: 'my-key',
  ssh_key: 'ssh-ed25519 AAAA...',
});

// List SSH keys
const keys = await client.sshKeys.list();

// Rename a key
await client.sshKeys.update(keys[0].id, 'laptop');
```

### VPS

```typescript
// Create a VPS
const task = await client.vps.create('project-id', {
  name: 'web-server',
  plan_name: 'gp.small',
  template_name: 'debian-12',
  location_name: 'us-mia-1',
  ssh_key_ids: [12],
  enable_backups: true,
});

// Power actions
await client.vps.power('vps-id', 'restart_vps');

// Resize
await client.vps.resize('vps-id', 'gp.pro');

// Reinstall
await client.vps.reinstall('vps-id', 'debian-12');

// Plans by location with prices and stock
const plans = await client.vps.plans();

// Deletion protection and moving to another project
await client.vps.setProtection('vps-id', true);
await client.vps.moveToProject('vps-id', 12);

// SSH keys (installed on the next reinstall) and private network
await client.vps.addSSHKeys('vps-id', [12, 47]);
await client.vps.removeSSHKey('vps-id', 47);
await client.vps.attachNetwork('vps-id', 73);
await client.vps.detachNetwork('vps-id');

// Console session (valid 5 minutes); use the console from the CubePath panel (my.cubepath.com)
const vnc = await client.vps.vncSession('vps-id');

// Destroy
await client.vps.destroy('vps-id', true); // release floating IPs
```

#### Availability Groups

```typescript
// VPS in a group are spread over different hosts
const group = await client.vps.availabilityGroups.create({
  project_id: 12,
  name: 'web',
  location_name: 'eu-bcn-1',
});
await client.vps.availabilityGroups.addVPS(group.uuid, 'vps-id');
const groups = await client.vps.availabilityGroups.list(12);
await client.vps.availabilityGroups.removeVPS(group.uuid, 'vps-id');
await client.vps.availabilityGroups.delete(group.uuid);
```

#### VPS Backups

```typescript
// List backups
const backups = await client.vps.backups.list('vps-id');

// Create a backup
await client.vps.backups.create('vps-id', { notes: 'Before upgrade' });

// Restore a backup
await client.vps.backups.restore('vps-id', 'backup-id');

// Configure backup settings
await client.vps.backups.updateSettings('vps-id', {
  enabled: true,
  schedule_hour: 3,
  retention_days: 7,
  max_backups: 5,
});
```

#### VPS ISOs

```typescript
// List available ISOs
const isos = await client.vps.isos.list('vps-id');

// Mount an ISO
await client.vps.isos.mount('vps-id', 'iso-id');

// Unmount
await client.vps.isos.unmount('vps-id');
```

### Baremetal

A server reference (`baremetal-id` below) is the server uuid: `id` of a listed server is the uuid and `uuid` carries the same value. The fields that name a server in other objects (route next hop, BGP peer target, load balancer target, alert target, floating IP assignment) take the uuid too when their type is `baremetal`. The SDK rejects anything else, a server number included, with `baremetal reference must be a uuid` before sending a request.

**Breaking change (unreleased):** the API no longer knows server numbers. `Baremetal.id` is the uuid (it was the number), and a number passed where a baremetal is expected throws. Use the uuid shown in the dashboard or returned in `id`.

```typescript
// Deploy a bare metal server
const task = await client.baremetal.deploy('project-id', {
  model_name: 'c1.metal.plus',
  location_name: 'us-hou-1',
  hostname: 'db-primary',
  password: 'secure-password',
  ssh_key_ids: [12],
  os_name: 'debian-12',
  billing_period: 'quarterly', // monthly (default), quarterly, semiannually, yearly: paid up front
});

// Each model of listModels(), pricing.get() lists the periods it is sold for.
// price is the USD total of the WHOLE period; discount_percent is the saving against monthly.
const { locations } = await client.baremetal.listModels();
for (const m of locations[0].models) {
  for (const p of m.prices ?? []) console.log(m.model_name, p.period, p.months, p.price, p.monthly_equivalent, p.discount_percent);
}
// discount_value / discount_type are deprecated (always 0 / "fixed").

// Pay by bank transfer: nothing is charged, an unpaid invoice is created (due in 3 days) and the
// server is delivered once the transfer arrives. The Idempotency-Key header is sent for you
// (a random UUID unless you pass idempotencyKey; a retry with the same key returns the same order).
const order = await client.baremetal.deploy(
  'project-id',
  { model_name: 'c1.metal.plus', location_name: 'us-hou-1', hostname: 'db-primary', password: 'secure-password', payment_method: 'bank_transfer', billing_period: 'yearly' },
  { idempotencyKey: 'order-2026-12-14-db-primary' },
);
console.log(order.status, order.invoice_number, order.due_date, order.total, order.currency, order.bank_info);

// Power actions
await client.baremetal.power('baremetal-id', 'restart_metal');

// Rescue mode
const rescue = await client.baremetal.rescue('baremetal-id');
console.log(rescue.username, rescue.password);

// BMC sensors (temperatures in CELSIUS, fans in RPM; last_seen is the last BMC poll)
const sensors = await client.baremetal.bmcSensors('baremetal-id');

// Reinstall progress (the server status is 'deploying' while it runs) and cancel
const status = await client.baremetal.reinstallStatus('baremetal-id');
await client.baremetal.cancelReinstall('baremetal-id');

// Open the remote console (IPMI or KVM) with a temporary username and password
const session = await client.baremetal.ipmiSession('baremetal-id');

// Models by location, operating systems for a reinstall
const models = await client.baremetal.listModels();
const osOptions = await client.baremetal.listOS('baremetal-id');

// Protection, project, SSH keys and private network
await client.baremetal.setProtection('baremetal-id', true);
await client.baremetal.moveToProject('baremetal-id', 12);
await client.baremetal.addSSHKeys('baremetal-id', [12]);
await client.baremetal.attachNetwork('baremetal-id', 73);
```

### Networks

```typescript
// Create a private network
const network = await client.networks.create({
  name: 'internal',
  location_name: 'us-mia-1',
  ip_range: '10.0.0.0',
  prefix: 24,
  project_id: 'project-id',
});

// Update a network
await client.networks.update('network-id', { label: 'production' });

// Move it to another project
await client.networks.moveToProject(73, 12);

// BGP sessions between the network's routers and a server
const peer = await client.networks.createBGPPeer(73, {
  peer_type: 'vps',
  peer_target: 'vps-id',
  remote_asn: 65001,
});
const peers = await client.networks.listBGPPeers(73); // last_state, received_prefixes...
await client.networks.updateBGPPeer(73, peer.peer_id, { enabled: false });
await client.networks.deleteBGPPeer(73, peer.peer_id);
```

### Floating IPs

```typescript
// Acquire a floating IP
const ip = await client.floatingIPs.acquire('ipv4', 'us-mia-1');

// Assign to a VPS
await client.floatingIPs.assign('vps', 'vps-id', ip.address);

// Configure reverse DNS
await client.floatingIPs.configureReverseDNS(ip.address, 'web.example.com');

// Unassign and release
await client.floatingIPs.unassign(ip.address);
await client.floatingIPs.release(ip.address);
```

### Firewall

```typescript
// Create a firewall group
const group = await client.firewall.create({
  project_id: 12,
  name: 'web-rules',
  enabled: true,
  rules: [
    { direction: 'in', protocol: 'tcp', port: '443', source: '0.0.0.0/0' },
    { direction: 'in', protocol: 'tcp', port: '80', source: '0.0.0.0/0' },
  ],
});

// Copy it, with its rules, into another project of the organization. Both fields are optional:
// without project_id the copy stays in the same project, without name it keeps the source name
// in another project when it is free there and otherwise gets " (copy)" added.
const staging = await client.firewall.clone(group.id, { project_id: 14 });

// Replace the groups of a VPS (at most 10, in priority order; [] removes them all)
await client.firewall.assignToVPS('vps-id', {
  firewall_group_ids: [group.id],
});
```

### DNS

```typescript
// Create a DNS zone
const zone = await client.dns.createZone({ domain: 'example.com' });

// Add records
await client.dns.createRecord(zone.uuid, {
  name: 'www',
  record_type: 'A',
  content: '203.0.113.10',
  ttl: 300,
});

await client.dns.createRecord(zone.uuid, {
  name: 'mail',
  record_type: 'MX',
  content: 'mail.example.com',
  ttl: 3600,
  priority: 10,
});

// Verify zone delegation
const verification = await client.dns.verifyZone(zone.uuid);

// Health check on an A/AAAA record (Pro and Business zones): an unhealthy value is
// left out of the answers until it recovers
const record = (await client.dns.listRecordsByType(zone.uuid, 'A'))[0];
await client.dns.setHealthCheck(zone.uuid, record.uuid, {
  name: 'web',
  check_type: 'https',
  path: '/health',
});
const checks = await client.dns.listHealthChecks(zone.uuid);
await client.dns.deleteHealthCheck(zone.uuid, record.uuid);

// SOA settings
await client.dns.updateSOA(zone.uuid, { refresh: 7200 });

// Import a BIND zone file into a zone, or create a zone from one or from public DNS
await client.dns.importZoneFile(zone.uuid, fs.readFileSync('example.com.zone', 'utf8'));
await client.dns.createZoneFromFile('example.org', 12, fs.readFileSync('example.org.zone', 'utf8'));
await client.dns.createZoneFromScan('example.net', 12);

// GeoDNS regions, move to another project
const regions = await client.dns.listRegions();
await client.dns.moveZoneToProject(zone.uuid, 12);
```

### Load Balancer

```typescript
// Create a load balancer
const lb = await client.loadBalancer.create({
  name: 'web-lb',
  plan_name: 'lb.small',
  location_name: 'eu-bcn-1',
});

// Add a listener
const listener = await client.loadBalancer.createListener(lb.uuid, {
  name: 'https',
  protocol: 'tcp',
  source_port: 443,
  target_port: 443,
  algorithm: 'round_robin',
  sticky_sessions: false,
});

// Add targets
await client.loadBalancer.addTarget(lb.uuid, listener.uuid, {
  target_type: 'vps',
  target_uuid: 'vps-id',
  weight: 100,
});

// Configure health checks
await client.loadBalancer.configureHealthCheck(lb.uuid, listener.uuid, {
  protocol: 'http',
  path: '/health',
  interval_seconds: 10,
  timeout_seconds: 5,
  healthy_threshold: 3,
  unhealthy_threshold: 3,
});

// Add several targets at once
await client.loadBalancer.addTargets(lb.uuid, listener.uuid, [
  { target_type: 'vps', target_uuid: 'vps-id-1', port: 443 },
  { target_type: 'vps', target_uuid: 'vps-id-2', port: 443 },
]);

// Protection and project
await client.loadBalancer.setProtection(lb.uuid, true);
await client.loadBalancer.moveToProject(lb.uuid, 12);

// List available plans
const plans = await client.loadBalancer.listPlans();
```

### CDN

```typescript
// Create a CDN zone
const zone = await client.cdn.createZone({
  name: 'my-cdn',
  plan_name: 'cdn.starter',
});

// Add an origin
await client.cdn.createOrigin(zone.uuid, {
  name: 'primary',
  address: 'origin.example.com',
  port: 443,
  protocol: 'https',
  weight: 100,
  priority: 1,
  is_backup: false,
  health_check_enabled: true,
  health_check_path: '/health',
  verify_ssl: true,
  enabled: true,
});

// HTTP health check: GET /healthz every 15 s, down after 2 failures unless it answers 200 or 204.
// Omitted fields keep the API defaults (tcp, GET, "2xx 3xx", 10 s, 3). health_status "unknown"
// means no data yet, or "not checked" when no origin of the zone has its check on; origin.health_detail and origin.health_changed_at say why and since when.
await client.cdn.createOrigin(zone.uuid, {
  name: 'api',
  address: 'api.example.com',
  health_check_enabled: true,
  health_check_type: 'http',
  health_check_path: '/healthz',
  health_check_expected_status: '200 204',
  health_check_interval: 15,
  health_check_threshold: 2,
});

// Create an edge rule
await client.cdn.createRule(zone.uuid, {
  name: 'cache-static',
  rule_type: 'cache',
  priority: 1,
  action_config: { cache_ttl: 86400 },
  enabled: true,
});

// Get metrics (optional filters: country, asn, status, status_range, cache_status...)
const metrics = await client.cdn.getMetrics(zone.uuid, 'bandwidth', {
  minutes: 60,
  status_range: '5xx',
});

// Purge the cache everywhere, or some paths ("/img/*" purges a prefix)
await client.cdn.purgeCache(zone.uuid, { paths: ['/index.html', '/img/*'] });
const purges = await client.cdn.listPurges(zone.uuid);

// Token auth: enable it (the secret is returned once), then sign URLs
const { token_auth_secret } = await client.cdn.updateZone(zone.uuid, { token_auth_enabled: true });
const signed = await client.cdn.signURL(zone.uuid, { path: '/videos/clip.mp4', expires_in: 3600 });
await client.cdn.rotateTokenSecret(zone.uuid);
```

#### CDN WAF

```typescript
// Create a WAF rule
await client.cdn.waf.create(zone.uuid, {
  name: 'block-scanners',
  rule_type: 'block',
  priority: 1,
  action_config: { action: 'block' },
  match_conditions: { user_agent: '*scanner*' },
  enabled: true,
});

// List WAF rules
const wafRules = await client.cdn.waf.list(zone.uuid);

// Firewall rules take an action: block (default), challenge or allow (not for firewall_ua)
await client.cdn.waf.create(zone.uuid, {
  name: 'challenge-hosting',
  rule_type: 'firewall_asn',
  priority: 10,
  action_config: { action: 'challenge', block_asns: [14061] },
  enabled: true,
});
// A bypass rule can skip "bot_protection" and "reputation". Rate limits count `by` ip, ip_path, net, asn,
// country, ja4, header, cookie or query (CDNRateLimitActionConfig), and match_conditions accept
// { ja4: ['t13d1516h2_8daaf6152771_02713d6af862'] }.
```

#### CDN cache limits, bot protection and security

```typescript
// Cache limits are set by the CubePath team and are read only for you (null means no limit).
// The zone detail carries them in zone.cache_limits; getCacheLimits adds how much you use.
const limits = await client.cdn.getCacheLimits(zone.uuid);
console.log(limits.max_object_bytes, limits.cache_rules.used, limits.purge.used_last_hour);

// Bot protection (off, log, challenge, block) and security level (off, low, medium, high).
// zone.bot_protection.available and zone.security.available say whether the platform lets you use them.
await client.cdn.updateZone(zone.uuid, {
  bot_protection: { mode: 'challenge', ai_crawlers: 'block' },
  security: { level: 'medium' },
});

// Security events ranked by reason, rule, ip, asn, country, path, user_agent, pop or ja4
const top = await client.cdn.securityAnalytics(zone.uuid, 'reason', { minutes: 1440, action: 'monitored' });
const timeline = await client.cdn.securityTimeline(zone.uuid, { minutes: 60 });
const ja4 = await client.cdn.topJa4(zone.uuid, { minutes: 60, limit: 10 });
```

### Kubernetes

```typescript
// Create a cluster
const cluster = await client.kubernetes.create({
  project_id: 'project-id',
  name: 'production',
  location_name: 'us-mia-1',
  ha_control_plane: true,
  node_pools: [
    { name: 'workers', plan: 'gp.small', count: 3 },
  ],
});

// Get kubeconfig
const kubeconfig = await client.kubernetes.getKubeconfig(cluster.uuid!);

// Regenerate the kubeconfig (scope kubernetes:write).
// WARNING: this issues a new client certificate and revokes the previous one within
// seconds. Every tool still using the old kubeconfig stops working, and a security
// email is sent. Download the new one with getKubeconfig() afterwards.
const started = await client.kubernetes.regenerateKubeconfig(cluster.uuid!);
// It returns once the task is queued. Poll the cluster until credential.regenerating is false:
// generation > started.base_generation means done; equal means it failed.
let c = await client.kubernetes.get(cluster.uuid!);
while (c.credential?.regenerating) {
  await new Promise((r) => setTimeout(r, 3000));
  c = await client.kubernetes.get(cluster.uuid!);
}
const ok = (c.credential?.generation ?? 0) > started.base_generation;
// Errors: 400 cluster not active/degraded, 409 another task running or a failed
// regeneration still retrying, 429 10-minute cooldown (CubePathError.isRateLimited).
// This call is never retried automatically (whatever maxRetries is): it is sent exactly once.

// List versions and plans
const versions = await client.kubernetes.listVersions();
const plans = await client.kubernetes.listPlans();

// Health metrics of the cluster and of one node (1h, 3h, 6h, 12h, 24h, 3d, 7d, 30d)
const metrics = await client.kubernetes.getMetrics(cluster.uuid!, '24h');
const nodeMetrics = await client.kubernetes.getNodeMetrics(cluster.uuid!, 'worker-1');

// Deletion protection
await client.kubernetes.setProtection(cluster.uuid!, true);
```

#### Node Pools

```typescript
// Add a node pool
const pool = await client.kubernetes.nodePools.create('cluster-uuid', {
  name: 'gpu-pool',
  plan: 'gp.pro',
  count: 2,
  auto_scale: true,
  labels: { workload: 'ml' },
});

// Scale up
await client.kubernetes.nodePools.addNodes('cluster-uuid', pool.uuid!, 2);

// Update autoscaling
await client.kubernetes.nodePools.update('cluster-uuid', pool.uuid!, {
  min_nodes: 2,
  max_nodes: 10,
  auto_scale: true,
});
```

#### Addons

```typescript
// List available addons
const addons = await client.kubernetes.addons.listAvailable();

// Install an addon
await client.kubernetes.addons.install('cluster-uuid', 'cert-manager');

// List installed addons
const installed = await client.kubernetes.addons.listInstalled('cluster-uuid');
```

### NAT Gateway

```typescript
// List available plans
const plans = await client.natGateway.listPlans();

// Create a NAT gateway
const gw = await client.natGateway.create({
  name: 'my-nat-gw',
  plan_name: 'nat.small',
  network_id: 42,
  project_id: 7,
});

// Get a NAT gateway
const gw = await client.natGateway.get('gw-uuid');

// Update name/label
await client.natGateway.update('gw-uuid', { label: 'production' });

// Resize to a different plan
await client.natGateway.resize('gw-uuid', 'nat.medium');

// Move to another project
await client.natGateway.moveToProject('gw-uuid', 12);

// Enable/disable deletion protection
await client.natGateway.setProtection('gw-uuid', true);

// Traffic metrics (H1 by default: H1, H3, H6, H12, H24, D3, D7, D30) and month-to-date usage
const metrics = await client.natGateway.getMetrics('gw-uuid', 'H24');
const bandwidth = await client.natGateway.getBandwidthUsage('gw-uuid');

// Delete a NAT gateway
await client.natGateway.delete('gw-uuid');
```

### Object Storage

S3 compatible buckets. Buckets and keys are created asynchronously: poll until `status` is
`active`. Use any S3 client (AWS SDK, rclone, aws cli) with the key against the tier `endpoint`.

```typescript
// List tiers with endpoint, prices and free tier
const tiers = await client.objectStorage.listTiers();

// Create a bucket
const bucket = await client.objectStorage.createBucket({
  name: 'my-backups',
  tier: 'infrequent_access',
  project_id: 12,
});

// Get a bucket (connection info, month usage, CDN origin)
const detail = await client.objectStorage.getBucket(bucket.uuid);

// Versioning or deletion protection
await client.objectStorage.updateBucket(bucket.uuid, { versioning: 'enabled', protected: true });

// Create an access key: the secret is only returned here
const key = await client.objectStorage.createKey({
  name: 'backups',
  tier: 'infrequent_access',
  permission: 'read_write',
  bucket_uuids: [bucket.uuid], // omit for every bucket of the project
});
console.log(key.access_key_id, key.secret_access_key, key.endpoint, key.region);

// Edit a key in place (same access key id and secret): only the fields you set change.
// all_buckets: true means every bucket of the project in the tier, including future ones.
await client.objectStorage.updateKey(key.uuid, { name: 'backups-ro', permission: 'read_only', bypass_governance: false });
await client.objectStorage.updateKey(key.uuid, { bucket_uuids: [bucket.uuid] });
await client.objectStorage.updateKey(key.uuid, { all_buckets: true });

// List buckets and keys, month usage and cost
const buckets = await client.objectStorage.listBuckets({ project_id: 12 });
const keys = await client.objectStorage.listKeys();
const usage = await client.objectStorage.getUsage({ period: '2026-09' });

// Charts of one bucket (GraphQL): stored size and objects, traffic and responses per step
// over H1, H3, H6, H12, H24 (default), D3, D7 or D30
const metrics = await client.objectStorage.getBucketMetrics(bucket.uuid, 'D7');

// Delete a key, and a bucket (force purges its content first)
await client.objectStorage.deleteKey(key.uuid);
await client.objectStorage.deleteBucket(bucket.uuid, { force: true });
```

Lifecycle rules delete objects in the background, permanently. `putBucketLifecycle` replaces every
rule and is applied asynchronously (seconds, up to about 12 minutes after a previous change of the same
bucket); objects go within 48 hours of their due date. In a versioned bucket an expiration only
adds a delete marker: add a `noncurrent_version_expiration` rule to free space.

```typescript
const change = await client.objectStorage.putBucketLifecycle(bucket.uuid, [
  { id: 'logs-30d', enabled: true, filter: { prefix: 'logs/' }, expiration: { days: 30 } },
  { id: 'old-versions', enabled: true, noncurrent_version_expiration: { noncurrent_days: 30 } },
]);
const lifecycle = await client.objectStorage.getBucketLifecycle(bucket.uuid); // applied when applied_generation >= generation
await client.objectStorage.deleteBucketLifecycle(bucket.uuid);
```

#### Object Lock

Object Lock (WORM) keeps object versions from being deleted or overwritten until their
retention date. It can only be enabled when the bucket is created, never later; the bucket
always keeps versioning enabled and is created with deletion protection on.

- `governance`: keys created with `bypass_governance` can still delete a version early (sending
  `x-amz-bypass-governance-retention: true`).
- `compliance`: nobody can delete a version or shorten its retention before the date, CubePath
  included. Only organizations that support enabled for it can use it.

```typescript
const vault = await client.objectStorage.createBucket({
  name: 'veeam-repo',
  tier: 'infrequent_access',
  object_lock: true, // implies versioning: do not send versioning: false
  object_lock_default: { mode: 'governance', days: 30 }, // or { mode, years }
  accept_object_lock_terms: true,
});
console.log(vault.object_lock.enabled);

// Change the default retention (a compliance rule can only be kept or lengthened).
// accept_object_lock_terms is needed when the rule turns compliance on or gets longer.
await client.objectStorage.setBucketObjectLock(vault.uuid, {
  default_retention: { mode: 'governance', years: 1 },
  accept_object_lock_terms: true,
});
await client.objectStorage.setBucketObjectLock(vault.uuid, { default_retention: null }); // remove it

// A key that may delete governance versions early (read_write only)
await client.objectStorage.createKey({
  name: 'veeam',
  tier: 'infrequent_access',
  permission: 'read_write',
  bypass_governance: true,
});

// Delete: disable protection first. bypass_governance (with force) also purges governance
// versions. Versions under compliance or a legal hold are kept: the bucket stays with
// locked_content_kept set and keeps being billed until their retention ends.
await client.objectStorage.deleteBucket(vault.uuid, { force: true, bypass_governance: true });
```

#### Replication

A replication copies every new object version of a source bucket to one destination,
asynchronously: another CubePath bucket of the same tier, or an external S3 compatible bucket
(AWS S3, Wasabi or another provider with versioning) reached over HTTPS on port 443.

- Versioning must be enabled on the source and on a CubePath destination. Buckets with Object
  Lock cannot be sources (a destination with Object Lock is fine).
- A CubePath destination lives on the same cluster as the source: it is not a disaster recovery
  copy. Use an external destination for an off site copy.
- Replication to an external destination is billed as egress of the source bucket (the existing
  objects copied by the backfill included). A CubePath destination costs no egress.
- To replicate into a bucket of another organization, its owner creates a one use grant and
  shares the token. Inside one organization no grant is needed.

```typescript
// Same organization: replicate photos/ into another bucket
const repl = await client.objectStorage.createReplication({
  source_bucket_uuid: bucket.uuid,
  destination: { type: 'cubepath', bucket_uuid: backup.uuid },
  prefix: 'photos/',
});

// Another organization: the destination owner creates a grant (the token is shown once)...
const grant = await client.objectStorage.createReplicationGrant(destBucketUuid, { note: 'for Acme', expires_in_days: 7 });
// ...and the source owner uses it
await client.objectStorage.createReplication({
  source_bucket_uuid: bucket.uuid,
  destination: { type: 'cubepath', bucket_uuid: destBucketUuid, grant_token: grant.token },
});

// External destination: the secret is never returned
await client.objectStorage.createReplication({
  source_bucket_uuid: bucket.uuid,
  destination: {
    type: 'external',
    provider: 'aws',
    endpoint: 's3.eu-west-1.amazonaws.com',
    region: 'eu-west-1',
    bucket: 'acme-backup',
    access_key_id: process.env.AWS_ACCESS_KEY_ID!,
    secret_access_key: process.env.AWS_SECRET_ACCESS_KEY!,
  },
  delete_marker_replication: true,
});

// Status, health, backfill and metrics
const detail = await client.objectStorage.getReplication(repl.uuid);
const outgoing = await client.objectStorage.listReplications({ direction: 'outgoing' });

// Pause, change the rules (null removes the prefix), rotate external credentials
await client.objectStorage.updateReplication(repl.uuid, { enabled: false });
await client.objectStorage.updateReplication(repl.uuid, { enabled: true, prefix: null });
await client.objectStorage.updateReplication(extUuid, { destination: { access_key_id: 'NEW', secret_access_key: 'NEW_SECRET' } });

// Send the existing objects again (optionally only those older than N days)
await client.objectStorage.resyncReplication(repl.uuid, 30);

// Remove it (the data already replicated stays), or stop an incoming one as destination owner
await client.objectStorage.deleteReplication(repl.uuid);
await client.objectStorage.revokeReplication(incomingUuid);

// Grants of a bucket, and revoking one that was not used
await client.objectStorage.listReplicationGrants(destBucketUuid);
await client.objectStorage.deleteReplicationGrant(grant.uuid);
```

#### Encryption at rest

Every bucket stores its objects encrypted with AES-256 (SSE-S3), at no charge; there is nothing
to configure and it cannot be turned off. `encryption` on a bucket is `null` until the bucket
default is applied, then `algorithm` is `AES256` and `scope` is `all_objects`, or `new_objects`
while objects uploaded before the default may still be stored unencrypted (they are re-encrypted
in the background). SSE-KMS is not available; SSE-C (your own key in each request) works through
any S3 client.

```typescript
const detail = await client.objectStorage.getBucket(bucket.uuid);
console.log(detail.encryption?.scope ?? 'not applied yet'); // 'all_objects' or 'new_objects'
```

Buckets are private. To serve one publicly, add it as an origin of a CDN zone:

```typescript
await client.cdn.createOrigin(zone.uuid, {
  name: 'my-bucket',
  object_storage_bucket_uuid: bucket.uuid,
});
```

#### Event Notifications

Send bucket events (`object.created`, `object.removed`, `object.tagging`) to a signed webhook
or to a Cloud Alerts channel. A destination belongs to the organization; a rule on a bucket picks
the events, an optional key prefix and suffix, and the destination. The signing secret is only
returned by `createEventDestination` and `rotateEventDestinationSecret`: store it then. After a
rotation the previous secret keeps signing for 24 hours.

```typescript
const { destination, signing_secret } = await client.objectStorage.createEventDestination({
  name: 'uploads-hook',
  type: 'webhook',
  url: 'https://example.com/hooks/storage', // or type: 'notificator', notificator_id: channelId
});

const rule = await client.objectStorage.createEventRule(bucket.uuid, {
  name: 'new-uploads',
  destination_uuid: destination.uuid,
  events: ['object.created'],
  prefix: 'incoming/',
}); // rule.status is "pending" until applied, then "active"

await client.objectStorage.testEventDestination(destination.uuid); // sends a cubepath.ping
const page = await client.objectStorage.listEventDeliveries(destination.uuid, { status: 'failed', limit: 20 });
// Older page: { before: page.next_before } while next_before is not null (unix milliseconds).

// Manage them: pause a rule, rotate the secret, delete (a destination only once it has no rules)
const rules = await client.objectStorage.listEventRules(bucket.uuid);
await client.objectStorage.updateEventRule(bucket.uuid, rule.uuid, { enabled: false });
const { signing_secret: newSecret } = await client.objectStorage.rotateEventDestinationSecret(destination.uuid);
await client.objectStorage.deleteEventRule(bucket.uuid, rule.uuid);
const destinations = await client.objectStorage.listEventDestinations();
await client.objectStorage.deleteEventDestination(destination.uuid);
```

Verify every webhook delivery before trusting it, against the raw body. `CubePath-Signature`
holds one or more `v1=<hex>` values (`v1=<new>, v1=<previous>` for 24 hours after a rotation), each the HMAC-SHA256 of `CubePath-Timestamp + "." + body`;
`verifyStorageEventSignature` compares them in constant time and rejects timestamps more than
5 minutes away:

```typescript
import express from 'express';
import { verifyStorageEventSignature } from '@cubepath/sdk';

app.post('/hooks/storage', express.raw({ type: '*/*' }), (req, res) => {
  try {
    verifyStorageEventSignature(secret, req.header('CubePath-Timestamp') ?? '', req.body,
      req.header('CubePath-Signature') ?? '');
  } catch {
    return res.sendStatus(401);
  }
  // Deliveries are at least once: deduplicate by the CubePath-Event-Id header.
  res.sendStatus(204);
});
```

#### Presigned URLs

This SDK talks to the CubePath API, not to S3. To share one object for a while, sign a
presigned GET URL with the official S3 SDK and one of your access keys: endpoint
`https://eu.cubestorage.io`, region `eu`, path style, SigV4. A URL lasts at most 24 hours
(86400 seconds), the file is always downloaded as an attachment (do not set
`ResponseContentDisposition` or any other `response-*` override: they are refused) and every
download counts as egress of the bucket. Deleting the access key that signed a URL cuts it
before it expires. From a terminal, `cubecli s3 presign <bucket>/<key> --expires 6h` does the
same.

```typescript
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const s3 = new S3Client({
  region: 'eu',
  endpoint: 'https://eu.cubestorage.io',
  forcePathStyle: true,
  credentials: { accessKeyId: key.access_key_id, secretAccessKey: key.secret_access_key },
});
const url = await getSignedUrl(
  s3,
  new GetObjectCommand({ Bucket: 'my-backups', Key: 'reports/2026-09.pdf' }),
  { expiresIn: 86400 },
);
```

### Spot instances

Spot plans (`plan.spot === true`, `gp.*.spot`) are cheaper and can be interrupted: the server gets
a notice, then is deleted. The notice and the risk level are on the server itself.

```typescript
const spot = await client.vps.spot(vpsId); // 404 when the server is not spot
if (spot.interruption) console.log('deleted at', spot.interruption.action_at);
console.log(spot.interruption_risk); // 'normal' | 'elevated'

const history = await client.vps.spotInterruptions(vpsId, { state: 'completed', limit: 20 });
const page = await client.spot.listInterruptions({ project_id: 7, since: '2026-12-01T00:00:00Z' });
// next page: client.spot.listInterruptions({ before: page.next_before ?? undefined })

const capacity = await client.spot.capacity({ location: 'us-mia-1' });

// Send spot events to a webhook destination (created with client.objectStorage.createEventDestination)
const rule = await client.spot.createEventRule({
  name: 'failover',
  destination_uuid: destination.uuid,
  events: ['vps.spot.interruption_notice', 'vps.spot.interrupted'],
});
const rules = await client.spot.listEventRules();
await client.spot.updateEventRule(rule.uuid, { enabled: false });
await client.spot.deleteEventRule(rule.uuid);
```

Spot webhooks are signed like the Object Storage ones. Verify against the raw body, then parse it as a `SpotEvent`:

```typescript
import express from 'express';
import { verifyStorageEventSignature, SpotEvent } from '@cubepath/sdk';

app.post('/hooks/spot', express.raw({ type: '*/*' }), (req, res) => {
  try {
    verifyStorageEventSignature(secret, req.header('CubePath-Timestamp') ?? '', req.body,
      req.header('CubePath-Signature') ?? '');
  } catch {
    return res.sendStatus(401);
  }
  const event = JSON.parse(req.body.toString('utf8')) as SpotEvent;
  if (event.type === 'vps.spot.interruption_notice') {
    // drain event.data.vps_id before event.data.interruption.action_at
  }
  res.sendStatus(204);
});
```

Each webhook body also carries `delivery: { id, attempt }` (`event.delivery?.attempt`), and `project_id` can be `null`. The `spot` block of a Kubernetes worker has `kubernetes_worker: true` and never a countdown.

### Managed Databases

MySQL, PostgreSQL, Valkey, ClickHouse and Apache Kafka. Databases are provisioned asynchronously: poll `get` until
`status` is `active`. Prices are per node (replica) per hour.

```typescript
// Plans by location, optionally for one engine
const plans = await client.managedDatabases.listPlans('postgresql');

const db = await client.managedDatabases.create({
  project_id: 12,
  name: 'app-db',
  engine: 'postgresql',
  version: '17.5.0',
  plan_uuid: plans[0].plans[0].uuid,
  replicas: 2,
});

const detail = await client.managedDatabases.get(db.uuid);
const creds = await client.managedDatabases.getCredentials(db.uuid); // host, port, username, password, uri

// Logical databases (not for Valkey or Kafka) and users: the user password is only returned here
await client.managedDatabases.databases.create(db.uuid, 'appdb');
const user = await client.managedDatabases.users.create(db.uuid, { username: 'app' });

// Tunable parameters
const config = await client.managedDatabases.getConfig(db.uuid);
await client.managedDatabases.updateConfig(db.uuid, { statement_timeout: 30000 });

// Scale, rotate the admin password, metrics
await client.managedDatabases.scale(db.uuid, { replicas: 3 });
await client.managedDatabases.rotateCredentials(db.uuid);
const metrics = await client.managedDatabases.getMetrics(db.uuid, { time_range: '24h' });

// Protection, label and backup policy, delete
await client.managedDatabases.setProtection(db.uuid, true);
await client.managedDatabases.update(db.uuid, { label: 'production' });
await client.managedDatabases.setProtection(db.uuid, false);
await client.managedDatabases.delete(db.uuid);

// What each engine offers: versions, node counts, endpoints, features
const engines = await client.managedDatabases.listEngines();

// ClickHouse: users take an access level and the databases they reach (the other engines refuse database_scope)
await client.managedDatabases.users.create(db.uuid, { username: 'ro', access_level: 'read', database_scope: ['app'] });
await client.managedDatabases.users.update(db.uuid, user.uuid, { access_level: 'write', database_scope: null });

// Apache Kafka: the credentials also carry schema_registry_url, the https address of its Schema Registry (same user and password, HTTP Basic)
const kafkaCreds = await client.managedDatabases.getCredentials(db.uuid);
console.log(kafkaCreds.schema_registry_url);

// Apache Kafka: topics and ACL rules (a new user has access to nothing until it gets a rule)
const topic = await client.managedDatabases.topics.create(db.uuid, { name: 'orders', partitions: 3 });
await client.managedDatabases.acls.create(db.uuid, {
  user_uuid: user.uuid,
  role: 'producer_consumer',
  topic_pattern_type: 'prefixed',
  topic_pattern: 'orders',
});
await client.managedDatabases.scale(db.uuid, { replicas: 1, confirm_data_redundancy_loss: true }); // from 3 servers to 1

// Allowed networks (null opens the database to any address), on-demand backup and restore
await client.managedDatabases.update(db.uuid, { allowed_cidrs: ['203.0.113.0/24'] });
// ... and/or your own Managed Lists of kind ip (at most 10); the firewall applies the union
await client.managedDatabases.update(db.uuid, { allowed_cidr_lists: ['<list uuid>'] });
const fw = await client.managedDatabases.get(db.uuid);
console.log(fw.allowed_cidrs, fw.allowed_cidr_lists, fw.allowed_cidrs_effective); // typed, list uuids, what is applied
await client.managedDatabases.backup(db.uuid);
const copy = await client.managedDatabases.restore(db.uuid, { name: 'orders-copy', restore_topics: ['orders'] });
// Once the restore has finished, the new instance carries the gaps of the backup and the final retention of each topic
const report = (await client.managedDatabases.get(copy.uuid)).restore_report;
for (const topic of report?.topics ?? []) console.log(topic.name, topic.records, topic.retention_ms_final, topic.gaps);
```

### DDoS Mitigation

Settings of your IPs with Premium DDoS protection. `network` is an IP or a subnet in CIDR form.

```typescript
const ips = await client.ddosMitigation.listIPs();

// Protection profile (levels 0-10, rate limits, geo / ASN / prefix list filtering)
const profile = await client.ddosMitigation.getProfile('203.0.113.10');
await client.ddosMitigation.updateProfile('203.0.113.10', { udp_validation_level: 1, udp_src_pps: 500, country_mode: 1 });
// udp_validation_level: 0 off, 1 per-source UDP limit that acts only while the IP is under a UDP
// attack (above udp_threshold_pps), 2 strict (also learns the usual sources and drops the first
// packets of unknown ones under attack). Level 2 needs Always-On mitigation (the read-only
// profile.udp_validation_level_2_allowed says whether it is accepted). Both levels need
// udp_threshold_pps > 0. udp_src_pps is 100..65534 and not above udp_threshold_pps; 0 or empty =
// udp_threshold_pps / 4 (minimum 100). Fields left out of an update keep their stored value.
await client.ddosMitigation.updateProfile('203.0.113.10', { udp_validation_level: 2 }); // Always-On only
await client.ddosMitigation.setProfileCountries('203.0.113.10', ['CN', 'RU']);
await client.ddosMitigation.setProfileASNs('203.0.113.10', [64496]);
const countries = await client.ddosMitigation.listCountries();

// Firewall rules (action 50 = TLS validation, protocol 6 = TCP)
await client.ddosMitigation.firewall.create({ network: '203.0.113.10', protocol: 6, dst_port: 443, action: 50 });
const rules = await client.ddosMitigation.firewall.list('203.0.113.10');
await client.ddosMitigation.firewall.delete(rules[0].id);

// Prefix lists
await client.ddosMitigation.prefixLists.create({ name: 'office' });
const list = (await client.ddosMitigation.prefixLists.list()).find((l) => l.name === 'office')!;
await client.ddosMitigation.prefixLists.addEntry(list.uuid, '198.51.100.0/24');
await client.ddosMitigation.setProfilePrefixLists('203.0.113.10', [list.uuid]);

// Traffic seen by the scrubbers
const stats = await client.ddosMitigation.traffic.stats({
  start_time: '2026-09-30T00:00:00Z',
  end_time: '2026-09-30T01:00:00Z',
  interval: '5m',
});
const packets = await client.ddosMitigation.traffic.capture({
  start_time: '2026-09-30T00:00:00Z',
  end_time: '2026-09-30T01:00:00Z',
  destination_ip: '203.0.113.10',
  include_actions: ['DROP'],
  limit: 1000,
});
```

### Cloud Alerts

```typescript
// A channel: email goes to your address, the others take their settings in `config`
// (webhook_url for Slack, Discord, Squadcast, Teams and signed webhooks,
// routing_key for PagerDuty, bot_token and chat_id for Telegram). Secret settings come back masked.
// `types()` lists the types and their settings; `rotateSecret()` renews the signing secret of a
// signed_webhook channel (the old one works for 24 hours).
// await client.cloudAlerts.notificators.create({ name: 'oncall', type: 'pagerduty', config: { routing_key, region: 'eu' } });
// const { types } = await client.cloudAlerts.notificators.types();
const channel = await client.cloudAlerts.notificators.create({ name: 'ops', type: 'email' });

const alert = await client.cloudAlerts.create({
  project_id: 12,
  name: 'high cpu',
  target_type: 'vps',
  target_id: 'vps-id',
  metric_type: 'cpu',
  operator: 'gt',
  threshold: 90,
  duration_seconds: 300,
  actions: [{ action_type: 'notify', notificator_id: channel.id }],
});

// What can be watched: target types, their signals, units and ranges. A state signal (for
// example node_memory_pressure of a Kubernetes cluster) takes no operator or threshold.
const catalog = await client.cloudAlerts.catalog();

// Pause it, read its history, delete it
await client.cloudAlerts.update(alert.id, { status: 'disabled' });
const events = await client.cloudAlerts.history(alert.id);
await client.cloudAlerts.delete(alert.id);
await client.cloudAlerts.notificators.delete(channel.id);
```

### Video Transcoder

Input from a URL or any S3 compatible bucket; output to your bucket (for example a CubePath
Object Storage bucket and key).

```typescript
const job = await client.transcoder.createJob({
  input: { source: 'url', url: 'https://example.com/video.mp4' },
  output: {
    s3: {
      endpoint: 'https://eu.cubestorage.io',
      region: 'eu',
      bucket: 'my-videos',
      path: 'out/',
      access_key: key.access_key_id,
      secret_key: key.secret_access_key,
    },
  },
  outputs: [
    { type: 'file', codec: 'h264', height: 720, container: 'mp4' },
    { type: 'thumbnails' },
  ],
  idempotency_key: 'video-42',
});

// Poll until completed, failed or canceled
const current = await client.transcoder.getJob(job.uuid);
const files = await client.transcoder.getJobOutputs(job.uuid);

// Many inputs at once, list, cancel
const batch = await client.transcoder.createBatch({
  output: { s3: { bucket: 'my-videos', path: 'hls/' } },
  outputs: [{ type: 'hls' }],
  inputs: [{ url: 'https://example.com/a.mp4', out_subpath: 'a/' }],
});
const page = await client.transcoder.listJobs({ batch_id: batch.batch_id, limit: 100 });
await client.transcoder.cancelJob(job.uuid);
```

### Pricing

```typescript
// Get all pricing information
const pricing = await client.pricing.get();

for (const location of pricing.vps.locations) {
  console.log(`${location.location_name}: ${location.description}`);
  for (const cluster of location.clusters) {
    for (const plan of cluster.plans) {
      // price_per_hour is null for a plan sold only by period (1, 3, 6 or 12 months)
      const price = plan.price_per_hour === null ? 'period only' : `$${plan.price_per_hour}/hr`;
      console.log(`  ${plan.plan_name}: ${price}`);
    }
  }
}
```

### DDoS

```typescript
// List DDoS attacks (empty when there are none)
const attacks = await client.ddos.listAttacks();
for (const attack of attacks) {
  console.log(`${attack.ip_address}: ${attack.status} (${attack.duration}s)`);
}

// Details and traffic graph of one attack
const details = await client.ddos.getAttackDetails(attacks[0].attack_id);
const graph = await client.ddos.getAttackTrafficGraph(attacks[0].attack_id);
```

## Error Handling

```typescript
import { CubePath, CubePathError } from '@cubepath/sdk';

const client = new CubePath({ apiKey: 'your-api-key' });

try {
  await client.vps.get('non-existent-id');
} catch (err) {
  if (CubePathError.isNotFound(err)) {
    console.log('VPS not found');
  } else if (CubePathError.isRateLimited(err)) {
    console.log('Rate limited, retries exhausted');
  } else if (CubePathError.isServerError(err)) {
    console.log('Server error');
  } else if (err instanceof CubePathError) {
    console.log(`API error ${err.statusCode}: ${err.message}`);
  }
}
```

### Tokens limited to projects

An API token can be limited to some projects of the organization (a project collaborator's token always is). With such a token:

- `CubePathError.isNotFound(err)` also means "outside the projects of the token": a resource of another project gets the same 404 as one that does not exist. `vps.get`, `baremetal.get` and `projects.get` look the resource up in `GET /projects/` and throw a `CubePathError` with status 404 when it is not there (before, a plain `Error`).
- A route of the organization (floating IPs, alert channels, creating or deleting projects...) answers 403: use `CubePathError.isForbidden(err)`.
- A call that creates a resource needs an explicit project id. Without one the API does not pick a "default project": it answers 400 `project.id_required`.
- `client.limited` is true once any answer carried the `X-CubePath-Limited: projects` header (success or error). It stays true for the life of the client, and it is false before the first answer.
- `client.account.me()` (token scope `account:read`) returns `project_access`: `mode` (`all` or `selected`), the `projects` the token reaches (`id`, `name`, `role`) and `token_limited`.

```typescript
try {
  await client.vps.get(vpsId);
} catch (err) {
  if (CubePathError.isNotFound(err) && client.limited) {
    // not found, or outside the projects of this token: do not treat it as "already deleted"
  }
}
```

## Related Projects

- [cubepath-go-sdk](https://github.com/CubePathInc/cubepath-go-sdk) - Go SDK
- [cubecli](https://github.com/CubePathInc/cubecli) - CLI tool
- [terraform-provider-cubepath](https://github.com/CubePathInc/terraform-provider-cubepath) - Terraform provider

## License

MIT
