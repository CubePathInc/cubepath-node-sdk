// ── Client ──────────────────────────────────────────────────────────────────

export interface ClientOptions {
  apiKey: string;
  baseURL?: string;
  aiGatewayBaseURL?: string;
  userAgent?: string;
  maxRetries?: number;
  retryWaitMin?: number;
  retryWaitMax?: number;
  rateLimit?: number;
  timeout?: number;
}

export interface APIErrorResponse {
  statusCode: number;
  message: string;
  detail?: string;
}

// ── Projects ────────────────────────────────────────────────────────────────

export interface Project {
  id: string;
  /** Returned by create. */
  project_id?: number;
  name: string;
  description?: string;
  created_at: string;
}

export interface ProjectResponse {
  id: string;
  name: string;
  description?: string;
  created_at: string;
  vps: VPS[];
  networks: Network[];
  baremetals: Baremetal[];
}

export interface CreateProjectRequest {
  name: string;
  description?: string;
}

export interface UpdateProjectRequest {
  name?: string;
}

/** Generic `{ detail }` answer of the API's action endpoints. */
export interface DetailResponse {
  detail: string;
}

// ── SSH Keys ────────────────────────────────────────────────────────────────

export interface SSHKey {
  id: string;
  name: string;
  ssh_key: string;
  fingerprint: string;
  key_type: string;
  created_at: string;
}

export interface CreateSSHKeyRequest {
  name: string;
  ssh_key: string;
}

export interface UpdateSSHKeyResponse {
  detail: string;
  sshkey: {
    id: number;
    name: string;
    ssh_key: string;
    fingerprint?: string | null;
    key_type?: string | null;
  };
}

// ── VPS ─────────────────────────────────────────────────────────────────────

export interface VPS {
  id: string;
  name: string;
  label?: string;
  project_id: string;
  status: string;
  user: string;
  plan: VPSPlan;
  template: VPSTemplate;
  location: Location;
  floating_ips?: string;
  ipv4: string;
  ipv6: string;
  network?: NetworkInfo;
  ssh_keys?: string[];
  /** null when the server is not a spot instance. */
  spot?: VPSSpot | null;
  created_at: string;
}

export interface VPSPlan {
  id: string;
  plan_name: string;
  cpu: number;
  ram: number;
  storage: number;
  bandwidth: number;
  /** List price per hour; null for a plan sold only by period (1, 3, 6 or 12 months), which has no hourly price. */
  price_per_hour: number | null;
  /** Hourly price with the active discount; null when there is no discount. price_per_hour stays the list price. */
  effective_price_per_hour?: number | null;
  discount_percent?: number | null;
  discount_label?: string | null;
  /** True for spot plans (gp.*.spot): cheaper, and the server can be interrupted and deleted. */
  spot?: boolean;
}

export interface VPSTemplate {
  id: string;
  template_name: string;
  os_name: string;
  version: string;
}

export interface VPSAppTemplate {
  app_name: string;
  version: string;
  recommended_plan: string;
  app_docs: string;
  app_wiki: string;
  license_type: string;
  description: string;
}

export interface VPSTemplatesResponse {
  operating_systems: VPSTemplate[];
  applications: VPSAppTemplate[];
}

export interface Location {
  id: string;
  location_name: string;
  description: string;
}

export interface NetworkInfo {
  id: string;
  name: string;
  assigned_ip: string;
}

export interface CreateVPSRequest {
  name: string;
  plan_name: string;
  template_name: string;
  location_name: string;
  label?: string;
  network_id?: string;
  ssh_key_ids?: number[];
  user?: string;
  password?: string;
  ipv4?: boolean;
  ipv6?: boolean;
  enable_backups?: boolean;
  custom_cloud_init?: string;
  firewall_group_ids?: string[];
  availability_group_uuid?: string;
}

export interface UpdateVPSRequest {
  name?: string;
  label?: string;
}

export interface TaskResponse {
  task_id?: string;
  message?: string;
  detail?: string;
}

export type VPSPowerAction = 'start_vps' | 'stop_vps' | 'restart_vps' | 'reset_vps';

export interface VPSPlanOption {
  plan_name: string;
  ram: number;
  cpu: number;
  storage: number;
  bandwidth: number;
  /** List price per hour; null for a plan sold only by period (1, 3, 6 or 12 months), which has no hourly price. */
  price_per_hour: number | null;
  /** Hourly price with the active discount; null when there is no discount. price_per_hour stays the list price. */
  effective_price_per_hour?: number | null;
  discount_percent?: number | null;
  discount_label?: string | null;
  /** 2 available, 1 out of stock. */
  status?: number;
  /** True for spot plans (gp.*.spot): cheaper, and the server can be interrupted and deleted. */
  spot?: boolean;
}

export interface VPSPlansResponse {
  locations: Array<{
    location_name: string;
    description: string;
    clusters: Array<{
      cluster_name: string;
      type?: string;
      plans: VPSPlanOption[];
    }>;
  }>;
}

export interface VNCSession {
  /** Console session (valid 5 minutes). Use the console from the CubePath panel (my.cubepath.com). */
  websocket_url: string;
  session_id: string;
  /** @deprecated Always empty or absent; the console needs no password. */
  vnc_info?: { ticket?: string };
}

// ── VPS Availability Groups ─────────────────────────────────────────────────

export interface AvailabilityGroup {
  uuid: string;
  project_id: number;
  name: string;
  description: string | null;
  /** Placement strategy; `spread` puts every VPS on a different host. */
  strategy: string;
  location_name: string;
  max_servers: number;
  vps_count?: number;
  vps_list?: Array<{ id: number; name: string; label: string; status: string }>;
  created_at: string;
}

export interface CreateAvailabilityGroupRequest {
  project_id: number;
  name: string;
  description?: string;
  location_name: string;
}

export interface CreateAvailabilityGroupResponse {
  detail: string;
  uuid: string;
  project_id: number;
  name: string;
  description: string;
  strategy: string;
  location_name: string;
  max_servers: number;
  vps_count: number;
}

export interface AvailabilityGroupMemberResponse {
  detail: string;
  vps_id: number;
  vps_name: string;
  group_uuid?: string;
  group_name?: string;
}

// ── VPS Backups ─────────────────────────────────────────────────────────────

export interface VPSBackup {
  id: string;
  vps_id?: number;
  /** manual or automatic */
  backup_type: string;
  /** pending, in_progress, completed, failed or deleted */
  status: string;
  progress: number;
  size_gb: number | null;
  notes?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
  error_message?: string | null;
  created_at: string;
}

export interface ListVPSBackupsParams {
  limit?: number;
  offset?: number;
}

export interface VPSBackupSettings {
  enabled: boolean;
  schedule_hour: number;
  retention_days: number;
  max_backups: number;
}

export interface CreateVPSBackupRequest {
  notes?: string;
}

export interface UpdateVPSBackupSettingsRequest {
  enabled: boolean;
  schedule_hour: number;
  retention_days: number;
  max_backups: number;
}

// ── VPS ISOs ────────────────────────────────────────────────────────────────

export interface ISO {
  id: string;
  name: string;
  file_size: number;
  is_mounted: boolean;
}

export interface ISOListResponse {
  items: ISO[];
  mounted_iso_id?: string;
}

// ── Baremetal ───────────────────────────────────────────────────────────────

export interface Baremetal {
  /** The server uuid, the reference every baremetal method takes. */
  id: string;
  /** The same uuid as `id`. */
  uuid: string;
  hostname: string;
  label?: string;
  project_id: string;
  status: string;
  user: string;
  os: OSInfo;
  location: Location;
  baremetal_model: BaremetalModel;
  floating_ips?: string[];
  monitoring_enable: boolean;
  ssh_username: string;
  ssh_key?: SSHKeyRef;
  created_at: string;
}

export interface BaremetalModel {
  id: string;
  model_name: string;
  cpu: number;
  cpu_specs: string;
  cpu_bench: number;
  ram: number;
  ram_size: string;
  ram_type: string;
  storage_type: string;
  disk_count: number;
  disk_size: string;
  disk_type: string;
  port: string;
  kvm: boolean;
  price: number;
}

export interface OSInfo {
  id: string;
  name: string;
  version: string;
}

export interface SSHKeyRef {
  name: string;
}

export interface CreateBaremetalRequest {
  model_name: string;
  location_name: string;
  hostname: string;
  label?: string;
  user?: string;
  password: string;
  ssh_key_ids?: number[];
  os_name?: string;
  disk_layout_name?: string;
  /** Months paid up front, renewed at the same period. Default `monthly`. Only the periods a model lists in `prices` are sold. */
  billing_period?: BaremetalBillingPeriod;
  /** `card` (default) or `bank_transfer` (unpaid invoice due in 3 days, server delivered once paid; needs an Idempotency-Key). */
  payment_method?: BaremetalPaymentMethod;
}

export type BaremetalBillingPeriod = 'monthly' | 'quarterly' | 'semiannually' | 'yearly';

export type BaremetalPaymentMethod = 'card' | 'bank_transfer';

/** Options of `baremetal.deploy`. */
export interface BaremetalDeployOptions {
  /**
   * Idempotency-Key header. Mandatory for `bank_transfer` orders: when omitted, the SDK generates a random UUID
   * for that call. Pass your own to make a retry return the same order. Not sent for card orders unless given.
   */
  idempotencyKey?: string;
}

/** One billing period of a bare metal model. `price` is the USD total of the WHOLE period. */
export interface BaremetalPeriodPrice {
  period: BaremetalBillingPeriod;
  months: number;
  price: number;
  setup_fee: number;
  monthly_equivalent: number;
  /** Saving against paying monthly; 0 for monthly. */
  discount_percent: number;
}

/** Bank details of an invoice, same shape as `bank_info` of GET /invoices. */
export type BaremetalBankInfo = Record<string, unknown>;

/** Extra fields of the answer of a deploy paid by bank transfer (`status` is `awaiting_payment`). */
export interface BaremetalDeployBankTransferFields {
  status?: string;
  payment_method?: string;
  hostname?: string;
  model?: string;
  location?: string;
  billing_period?: BaremetalBillingPeriod;
  period_months?: number;
  setup_fee?: number;
  period_price?: number;
  monthly_price?: number;
  addons_period?: number;
  addons_setup?: number;
  total?: number;
  currency?: string;
  invoice_number?: string;
  due_date?: string;
  /** Bank details; null when no bank account is configured. */
  bank_info?: BaremetalBankInfo | null;
}

/** Answer of `baremetal.deploy`: the task, plus the invoice fields when paid by bank transfer. */
export type BaremetalDeployResponse = TaskResponse & BaremetalDeployBankTransferFields;

export interface UpdateBaremetalRequest {
  hostname?: string;
  label?: string;
  tags?: string[];
}

export interface ReinstallBaremetalRequest {
  os_name: string;
  disk_layout_name?: string;
  user?: string;
  password: string;
  hostname?: string;
  ssh_key_ids?: number[];
}

export interface RescueResponse {
  detail: string;
  username: string;
  password: string;
}

export interface BMCSensors {
  /** @deprecated No longer returned by the API; always an empty string. */
  node: string;
  /** false when the BMC has not been polled recently (see last_seen). */
  ipmi_available: boolean;
  power_on: boolean;
  /** Unix time of the last BMC poll, null when never polled. */
  last_seen: number | null;
  sensors: {
    temperatures: SensorReading[];
    fans: SensorReading[];
  };
}

export interface SensorReading {
  name: string;
  value: number;
  /** CELSIUS for temperatures, RPM for fans. */
  unit: string;
}

export interface IPMISession {
  proxy_url: string;
  credentials: {
    username: string;
    password: string;
  };
}

export interface ReinstallStatus {
  is_reinstalling: boolean;
  status: string;
  /** @deprecated No longer available; always an empty string. */
  os_name: string;
}

export type BaremetalPowerAction = 'start_metal' | 'stop_metal' | 'restart_metal';

export interface BaremetalDiskLayout {
  id: number;
  name: string;
  disk_layout_name: string;
  disk_type?: string | null;
  raid_type?: string | null;
  disk_count?: number | null;
}

export interface BaremetalOSOption {
  id: number;
  os_name: string;
  operating_system?: string | null;
  disk_layouts: BaremetalDiskLayout[];
}

export interface BaremetalModelOption {
  model_name: string;
  price: number;
  /** @deprecated Always 0.0; the discount of a longer period is `prices[].discount_percent`. */
  discount_value: number;
  /** @deprecated Always `fixed`; meaningless now. */
  discount_type?: string | null;
  /** Billing periods the model is sold for, ordered by months. A period is sold only if its row exists. */
  prices?: BaremetalPeriodPrice[];
  cpu: string;
  cpu_specs: string;
  cpu_bench?: number | null;
  ram_size: number;
  ram_type: string;
  disk_size: string;
  disk_type?: string | null;
  port: number;
  setup: number;
  kvm: string;
  stock_available: number;
}

export interface BaremetalModelsResponse {
  locations: Array<{
    location_name: string;
    description: string;
    models: BaremetalModelOption[];
  }>;
}

// ── Networks ────────────────────────────────────────────────────────────────

export interface Network {
  id: string;
  name: string;
  label?: string;
  project_id: string;
  location_name: string;
  ip_range: string;
  prefix: number;
  created_at: string;
}

export interface CreateNetworkRequest {
  name: string;
  location_name: string;
  ip_range: string;
  prefix: number;
  project_id: string;
  label?: string;
}

export interface UpdateNetworkRequest {
  name?: string;
  label?: string;
}

export interface NetworkRoute {
  id: string;
  network_id: number;
  destination: string;
  next_hop_type: 'ip' | 'vps' | 'baremetal';
  next_hop_target: string;
  resolved_next_hop_ip?: string;
  description?: string;
  created_at: string;
}

export interface CreateNetworkRouteRequest {
  destination: string;
  next_hop_type: 'ip' | 'vps' | 'baremetal';
  next_hop_target: string;
  description?: string;
}

export type BGPPeerType = 'ip' | 'vps' | 'baremetal';

export interface BGPPeer {
  id: string;
  network_id: number;
  peer_type: BGPPeerType;
  /** A private IP of the network, the id of a VPS or the uuid of a baremetal attached to it. */
  peer_target: string;
  remote_asn: number;
  max_prefix: number;
  description?: string | null;
  enabled: boolean;
  created_at: string;
  resolved_peer_ip?: string | null;
  /** Session state reported by the network's routers, e.g. Established. */
  last_state?: string | null;
  prefixes_received?: number | null;
  last_state_at?: string | null;
  received_prefixes?: string[];
}

export interface CreateBGPPeerRequest {
  peer_type: BGPPeerType;
  peer_target: string;
  remote_asn: number;
  max_prefix?: number;
  description?: string;
}

export interface CreateBGPPeerResponse {
  detail: string;
  peer_id: string;
  peer_type: string;
  peer_target: string;
  remote_asn: number;
}

export interface UpdateBGPPeerRequest {
  max_prefix?: number;
  description?: string;
  enabled?: boolean;
}

// ── Floating IPs ────────────────────────────────────────────────────────────

export interface FloatingIP {
  id: string;
  address: string;
  type: string;
  status: string;
  is_primary: boolean;
  location_name: string;
  protection_type: string;
  vps_name?: string;
  baremetal_name?: string;
}

export interface Subnet {
  prefix: string;
  protection_type: string;
  ip_addresses: FloatingIP[];
}

export interface FloatingIPsResponse {
  single_ips: FloatingIP[];
  subnets: Subnet[];
}

// ── Firewall ────────────────────────────────────────────────────────────────

export interface FirewallGroup {
  id: string;
  project_id: string;
  name: string;
  rules: FirewallRule[];
  enabled: boolean;
  vps_count?: number;
}

export interface FirewallRule {
  /** in or out */
  direction: string;
  /** tcp, udp, icmp or gre */
  protocol: string;
  port?: string;
  source?: string;
  comment?: string;
}

export interface CreateFirewallGroupRequest {
  /** Project the group belongs to (required; sent as a query parameter). */
  project_id: number | string;
  name: string;
  rules: FirewallRule[];
  enabled: boolean;
}

export interface UpdateFirewallGroupRequest {
  name?: string;
  rules?: FirewallRule[];
  enabled?: boolean;
}

/** Both fields are optional. */
export interface CloneFirewallGroupRequest {
  /** Destination project, in the same organization. Omitted: the project of the source group. */
  project_id?: number | string;
  /**
   * Name of the copy. Omitted: the source name when the copy goes to another project and the name is
   * free there; otherwise `<name> (copy)`, `<name> (copy 2)`...
   */
  name?: string;
}

export interface VPSFirewallGroupsRequest {
  firewall_group_ids: string[];
}

export interface VPSFirewallGroupsResponse {
  detail: string;
  /** @deprecated The API returns `detail`. */
  message?: string;
  vps_id: string;
  firewall_groups: string[];
  sync_task_created: boolean;
}

// ── DNS ─────────────────────────────────────────────────────────────────────

export interface DNSZone {
  uuid: string;
  domain: string;
  status: string;
  records_count: number;
  nameservers: string[];
  project_id?: string;
  created_at: string;
  /** Ownership proof: TXT record to publish in the DNS that serves the domain now, before verifying. Null when no proof is needed. */
  verification_txt_name?: string | null;
  verification_txt_value?: string | null;
}

export interface DNSRecord {
  uuid: string;
  zone_uuid: string;
  name: string;
  record_type: string;
  type: string;
  content: string;
  ttl: number;
  priority?: number;
  weight?: number;
  port?: number;
  comment?: string;
}

export interface SOARecord {
  primary_ns: string;
  hostmaster: string;
  serial: number;
  refresh: number;
  retry: number;
  expire: number;
  minimum: number;
}

export interface ZoneVerifyResponse {
  verified: boolean;
  /** Explanation of the result, as the API sends it. */
  detail?: string;
  /** @deprecated The API sends `detail`; this is never set. */
  message?: string;
  next_check_at?: string;
}

export interface ZoneScanResponse {
  imported: number;
  skipped: number;
  errors: string[];
  records: DNSRecord[];
  /** Set when the call created the zone and its domain has to prove its owner with a TXT record. */
  verification_txt_name?: string | null;
  verification_txt_value?: string | null;
}

export interface CreateDNSZoneRequest {
  domain: string;
  project_id?: string;
}

export interface CreateDNSRecordRequest {
  name: string;
  record_type: string;
  content: string;
  ttl: number;
  priority?: number;
  weight?: number;
  port?: number;
  comment?: string;
}

export interface UpdateDNSRecordRequest {
  name?: string;
  content?: string;
  ttl?: number;
  priority?: number;
}

export interface UpdateSOARequest {
  refresh?: number;
  retry?: number;
  expire?: number;
  minimum?: number;
  hostmaster?: string;
}

export interface DNSRegion {
  code: string;
  name: string;
}

export type DNSHealthCheckType = 'http' | 'https' | 'tcp' | 'ping';

export interface DNSHealthCheck {
  uuid: string;
  record_uuid: string;
  name: string;
  check_type: DNSHealthCheckType;
  target?: string | null;
  port?: number | null;
  path?: string | null;
  expected_status?: number | null;
  interval_secs: number;
  timeout_secs: number;
  healthy_threshold: number;
  unhealthy_threshold: number;
  enabled: boolean;
  /** healthy, unhealthy or unknown */
  last_status: string;
  last_check_at?: string | null;
  created_at: string;
  updated_at: string;
}

/** Health checks need a Pro or Business zone and an A or AAAA record. */
export interface UpsertDNSHealthCheckRequest {
  name: string;
  check_type: DNSHealthCheckType;
  /** Bare hostname or IP to probe; defaults to the record's own value. */
  target?: string;
  /** Required for tcp. */
  port?: number;
  /** http and https only; starts with "/". */
  path?: string;
  expected_status?: number;
  interval_secs?: number;
  timeout_secs?: number;
  healthy_threshold?: number;
  unhealthy_threshold?: number;
  enabled?: boolean;
}

export interface DNSImportResult {
  imported: number;
  skipped: number;
  errors: string[];
  records: DNSRecord[];
  /** Set when the call created the zone and its domain has to prove its owner with a TXT record. */
  verification_txt_name?: string | null;
  verification_txt_value?: string | null;
}

// ── Load Balancer ───────────────────────────────────────────────────────────

export interface LoadBalancer {
  uuid: string;
  name: string;
  label?: string;
  status: string;
  location_name: string;
  plan: LBPlan;
  plan_name: string;
  floating_ips: LBFloatingIP[];
  listeners: LBListener[];
  listeners_count: number;
  project_id?: string;
  created_at: string;
}

export interface LBPlan {
  name: string;
  price_per_hour: number;
  price_per_month: number;
  max_listeners: number;
  max_targets: number;
  connections_per_second: number;
}

export interface LBFloatingIP {
  address: string;
  type: string;
}

export interface LBListener {
  uuid: string;
  name: string;
  protocol: string;
  source_port: number;
  target_port: number;
  algorithm: string;
  sticky_sessions: boolean;
  enabled: boolean;
  targets: LBTarget[];
  targets_count: number;
  health_check?: Record<string, unknown>;
}

export interface LBTarget {
  uuid: string;
  target_type: string;
  target_uuid: string;
  target_name: string;
  target_ip: string;
  port: number;
  weight: number;
  enabled: boolean;
  health_status: string;
}

export interface LBLocationPlans {
  location_name: string;
  description: string;
  plans: LBPlan[];
}

export interface HealthCheckConfig {
  protocol: string;
  path?: string;
  interval_seconds: number;
  timeout_seconds: number;
  healthy_threshold: number;
  unhealthy_threshold: number;
  expected_codes?: string;
}

export interface CreateLoadBalancerRequest {
  name: string;
  plan_name: string;
  location_name: string;
  project_id?: string;
  label?: string;
  network_id?: number;
}

export interface UpdateLoadBalancerRequest {
  name?: string;
  label?: string;
}

export interface CreateListenerRequest {
  name: string;
  protocol: string;
  source_port: number;
  target_port: number;
  algorithm: string;
  sticky_sessions: boolean;
}

export interface UpdateListenerRequest {
  name?: string;
  target_port?: number;
  algorithm?: string;
  enabled?: boolean;
}

export interface AddTargetRequest {
  target_type: string;
  target_uuid: string;
  port?: number;
  weight: number;
}

export interface UpdateTargetRequest {
  port?: number;
  weight?: number;
  enabled?: boolean;
}

export interface BatchTargetRequest {
  /** vps, baremetal or availability_group */
  target_type: string;
  target_uuid: string;
  port?: number;
  weight?: number;
  enabled?: boolean;
}

export interface AddTargetsResponse {
  detail: string;
  targets?: Array<{ uuid: string; target_type: string; target_uuid: string; target_name?: string | null }>;
}

// ── CDN ─────────────────────────────────────────────────────────────────────

export interface CDNZone {
  uuid: string;
  name: string;
  domain: string;
  custom_domain?: string;
  status: string;
  plan_name: string;
  ssl_type?: string;
  project_id?: string;
  origins: CDNOrigin[];
  rules: CDNRule[];
  token_auth_enabled?: boolean;
  token_auth_ip_binding?: boolean;
  cors_enabled?: boolean;
  cors_allow_origins?: string | null;
  /** Only in the zone detail. Read only: the CubePath team sets the limits. */
  cache_limits?: CDNCacheLimits;
  bot_protection?: CDNBotProtection;
  security?: CDNSecurity;
  created_at: string;
  updated_at: string;
}

/** What the cache of a zone is limited to. null is no limit. The used* fields come only from getCacheLimits. */
export interface CDNCacheLimits {
  /** Largest object stored in the cache; a larger one is served without storing it. */
  max_object_bytes: number | null;
  min_rule_ttl_seconds: number | null;
  cache_rules: { max: number | null; used?: number | null };
  cache_key: {
    /** basic, lists or headers: how much a cache key rule may use. */
    level: 'basic' | 'lists' | 'headers';
    max_query_params: number;
    max_vary_headers: number;
  };
  stale: { max_grace_seconds: number | null; max_stale_if_error_seconds: number | null };
  purge: {
    per_hour: number | null;
    /** Whole-zone and prefix purges per hour. */
    heavy_per_hour: number | null;
    used_last_hour?: number | null;
    heavy_used_last_hour?: number | null;
  };
  quota_bytes: number | null;
  quota_bytes_used?: number | null;
  analytics_days: number | null;
}

export type CDNBotProtectionMode = 'off' | 'log' | 'challenge' | 'block';

export interface CDNBotProtection {
  mode: CDNBotProtectionMode;
  ai_crawlers: 'allow' | 'block';
  /** False while the platform has not enabled the feature: modes other than off are refused. */
  available: boolean;
  log_available: boolean;
}

export type CDNSecurityLevel = 'off' | 'low' | 'medium' | 'high';

export interface CDNSecurity {
  level: CDNSecurityLevel;
  /** "under_attack" while the Under Attack mode is on, otherwise the same as level. Read only. */
  level_effective: CDNSecurityLevel | 'under_attack';
  available: boolean;
  /** The reputation lists each level applies, by level. */
  lists: Record<string, string[]>;
}

/** Firewall rule actions (action_config.action of firewall_ip, firewall_country, firewall_asn; firewall_ua takes block and challenge). */
export type CDNFirewallAction = 'block' | 'challenge' | 'allow';

/** Protections a bypass rule can skip, added to action_config.skip. */
export type CDNBypassSkipExtra = 'bot_protection' | 'reputation';

/** Dimensions of the security analytics. ip, user_agent and ja4 need the cdn_visitors:view permission. */
export type CDNSecurityBy = 'reason' | 'rule' | 'ip' | 'asn' | 'country' | 'path' | 'user_agent' | 'pop' | 'ja4';

export type CDNSecurityAction = 'blocked' | 'challenged' | 'rate_limited' | 'monitored';

/** Rate limit rule fields (action_config of a rate_limit rule). header, cookie and query need by_name. */
export interface CDNRateLimitActionConfig {
  requests: number;
  period?: 1 | 10 | 60 | 300 | 600 | 3600;
  by?: 'ip' | 'ip_path' | 'net' | 'asn' | 'country' | 'ja4' | 'header' | 'cookie' | 'query';
  by_name?: string;
  /** 1 to 10 status codes; empty or unset counts every response. */
  count_status?: number[];
  action?: 'block' | 'challenge';
  /** 0 or 60 to 86400 seconds; 0 with action challenge. */
  mitigation_timeout?: number;
}

/** Universal match conditions that are new: JA4 TLS fingerprints (1 to 100, exact match). */
export interface CDNJa4MatchCondition {
  ja4?: string[];
}

export interface CDNSecurityAnalyticsParams {
  /** 1 to 43200, default 60. */
  minutes?: number;
  action?: CDNSecurityAction;
  reason?: string;
  rule_uuid?: string;
  /** 1 to 100, default 20. */
  limit?: number;
}

export interface CDNSecurityTimelineParams {
  minutes?: number;
  /** Width of each point in seconds, 60 to 86400, default 300. */
  bucket?: number;
  action?: CDNSecurityAction;
  reason?: string;
  rule_uuid?: string;
}

export interface CDNSecurityTopRow {
  key: string;
  /**
   * By rule the name of the rule of the zone or of the protection of the platform (the key when it has none; a rule
   * name is text the customer wrote), by reason the readable name of a few reasons, by asn the organization, else the key.
   */
  label: string;
  events: number;
  blocked: number;
  challenged: number;
  /** What a bot protection in log mode would have refused. */
  monitored: number;
  rate_limited: number;
}

export interface CDNSecurityTopResponse {
  zone_uuid: string;
  /** Not returned since the route moved to GraphQL; you know the zone. */
  domain?: string;
  period_minutes: number;
  by: CDNSecurityBy;
  /** Not returned since the route moved to GraphQL: the security log keeps 30 days. */
  retention_days?: number;
  /** Not returned since the route moved to GraphQL: asking for a visitor dimension without cdn_visitors:view is an error. */
  visitor_data_visible?: boolean;
  data: CDNSecurityTopRow[];
}

export interface CDNSecurityTimelinePoint {
  ts: string;
  blocked: number;
  challenged: number;
  monitored: number;
  rate_limited: number;
}

export interface CDNJa4Row {
  ja4: string;
  requests: number;
  user_agent_sample: string;
}

export interface CDNTopJa4Response {
  zone_uuid: string;
  /** Not returned since the route moved to GraphQL; you know the zone. */
  domain?: string;
  period_minutes: number;
  data: CDNJa4Row[];
}

export interface CDNOrigin {
  uuid: string;
  name: string;
  address: string;
  port: number;
  protocol: string;
  weight: number;
  priority: number;
  is_backup: boolean;
  health_check_enabled: boolean;
  health_check_path?: string;
  /** "tcp" or "http". The path, method and expected status only apply to "http". */
  health_check_type?: 'tcp' | 'http';
  health_check_method?: 'GET' | 'HEAD';
  /** Statuses or classes separated by spaces, such as "200" or "2xx 3xx". */
  health_check_expected_status?: string;
  /** Seconds. */
  health_check_interval?: number;
  health_check_threshold?: number;
  /** "unknown" also when no origin of the zone has its check on (not checked). */
  health_status?: 'healthy' | 'unhealthy' | 'unknown' | string;
  /** Why the origin is down. */
  health_detail?: string | null;
  /** ISO 8601 UTC time of the last health status change. */
  health_changed_at?: string | null;
  verify_ssl: boolean;
  host_header?: string;
  base_path?: string;
  enabled: boolean;
  /** Set when the origin serves a CubePath Object Storage bucket. */
  object_storage_bucket_uuid?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CDNRule {
  uuid: string;
  name: string;
  rule_type: string;
  priority: number;
  match_conditions?: Record<string, unknown>;
  action_config: Record<string, unknown>;
  enabled: boolean;
  expires_at?: string;
  created_at: string;
  updated_at: string;
}

export interface CDNPlan {
  uuid: string;
  name: string;
  description: string;
  price_per_gb: Record<string, unknown>;
  base_price_per_hour: number;
  max_zones: number;
  max_origins_per_zone: number;
  max_rules_per_zone: number;
  custom_ssl_allowed: boolean;
}

export interface CDNMetricsParams {
  minutes?: number;
  interval_seconds?: number;
  group_by?: string;
  limit?: number;
  /** Lowest score of the events returned (`waf/events` only). */
  min_score?: number;
  /** Filters (not every metric accepts the dimension it breaks down). CSV of ISO codes. */
  country?: string;
  /** CSV of AS numbers. */
  asn?: string;
  /** CSV of status codes; wins over status_range. */
  status?: string;
  /** 2xx, 3xx, 4xx or 5xx */
  status_range?: string;
  /** HIT or MISS */
  cache_status?: string;
  /** mobile, desktop or bot */
  device_type?: string;
  path_prefix?: string;
  /** previous_period adds the change against the period of the same length just before (summary only). */
  compare?: 'previous_period';
}

export interface CreateCDNZoneRequest {
  name: string;
  plan_name: string;
  custom_domain?: string;
  project_id?: string;
}

export interface UpdateCDNZoneRequest {
  name?: string;
  custom_domain?: string;
  ssl_type?: string;
  certificate_uuid?: string;
  /** Enabling it returns the new secret once as token_auth_secret. */
  token_auth_enabled?: boolean;
  /** Bind signed URLs to the client IP. */
  token_auth_ip_binding?: boolean;
  cors_enabled?: boolean;
  cors_allow_origins?: string;
  /** Only the keys that are set change. */
  bot_protection?: { mode?: CDNBotProtectionMode; ai_crawlers?: 'allow' | 'block' };
  /** under_attack is not a level: use the Under Attack settings. */
  security?: { level?: CDNSecurityLevel };
}

/** The API answers a message, plus the new secret when token auth gets enabled. */
export interface CDNZoneUpdateResponse extends Partial<CDNZone> {
  detail?: string;
  /** Shown only once. */
  token_auth_secret?: string | null;
}

/** Either `everything: true`, or up to 100 paths ("/img/*" purges a prefix). */
export interface CDNPurgeRequest {
  everything?: boolean;
  paths?: string[];
}

export interface CDNPurgeResponse {
  detail: string;
  purge_uuid: string;
  /** pending, in_progress, completed, partial, failed or expired */
  status: string;
}

export interface CDNPurgeProgress {
  expected: number;
  completed: number;
  failed: number;
}

export interface CDNPurge {
  purge_uuid: string;
  /** everything or paths */
  scope: string;
  paths: string[];
  status: string;
  requested_at?: string | null;
  completed_at?: string | null;
  nodes: CDNPurgeProgress;
  pops: Array<CDNPurgeProgress & { pop: string }>;
}

export interface CDNTokenSecretResponse {
  detail: string;
  /** Shown only once. */
  token_auth_secret: string;
}

export interface CDNSignURLRequest {
  /** Path (or full URL; only the path is signed). */
  path: string;
  /** Seconds, 60 to 604800 (default 3600). */
  expires_in?: number;
  /** Required when the zone binds tokens to the client IP. */
  client_ip?: string;
}

export interface CDNSignedURL {
  detail: string;
  signed_url: string;
  token: string;
  /** Unix time. */
  expires: number;
}

/**
 * Either an external origin (origin_url or address) or a CubePath Object Storage bucket
 * (object_storage_bucket_uuid). A bucket origin only accepts name, weight, priority and
 * is_backup next to the bucket uuid: the API sets every connection field itself.
 */
export interface CreateCDNOriginRequest {
  name: string;
  origin_url?: string;
  address?: string;
  port?: number;
  protocol?: string;
  weight?: number;
  priority?: number;
  is_backup?: boolean;
  health_check_enabled?: boolean;
  /** Only used when health_check_type is "http" (the API defaults it to "/"). */
  health_check_path?: string;
  /** "tcp" (default) or "http". Omitted health check fields keep the API defaults. */
  health_check_type?: 'tcp' | 'http';
  /** "GET" (default) or "HEAD". */
  health_check_method?: 'GET' | 'HEAD';
  /** 1 to 8 statuses or classes separated by spaces, such as "200" or "2xx 3xx" (default). */
  health_check_expected_status?: string;
  /** Seconds, 5 to 300 (default 10). */
  health_check_interval?: number;
  /** Checks that flip the status, 1 to 10 (default 3). */
  health_check_threshold?: number;
  verify_ssl?: boolean;
  host_header?: string;
  base_path?: string;
  enabled?: boolean;
  object_storage_bucket_uuid?: string;
}

export interface UpdateCDNOriginRequest {
  name?: string;
  address?: string;
  port?: number;
  protocol?: string;
  weight?: number;
  priority?: number;
  host_header?: string;
  base_path?: string;
  health_check_enabled?: boolean;
  /** Only used when health_check_type is "http" (the API defaults it to "/"). */
  health_check_path?: string;
  /** "tcp" (default) or "http". Omitted health check fields keep the API defaults. */
  health_check_type?: 'tcp' | 'http';
  /** "GET" (default) or "HEAD". */
  health_check_method?: 'GET' | 'HEAD';
  /** 1 to 8 statuses or classes separated by spaces, such as "200" or "2xx 3xx" (default). */
  health_check_expected_status?: string;
  /** Seconds, 5 to 300 (default 10). */
  health_check_interval?: number;
  /** Checks that flip the status, 1 to 10 (default 3). */
  health_check_threshold?: number;
  verify_ssl?: boolean;
  enabled?: boolean;
}

export interface CreateCDNRuleRequest {
  name: string;
  rule_type: string;
  priority: number;
  match_conditions?: Record<string, unknown>;
  action_config: Record<string, unknown>;
  enabled: boolean;
}

export interface UpdateCDNRuleRequest {
  name?: string;
  priority?: number;
  match_conditions?: Record<string, unknown>;
  action_config?: Record<string, unknown>;
  enabled?: boolean;
}

export type CDNMetricType =
  | 'summary'
  | 'requests'
  | 'bandwidth'
  | 'cache'
  | 'status-codes'
  | 'top-urls'
  | 'top-countries'
  | 'top-asn'
  | 'top-user-agents'
  | 'blocked'
  | 'pops'
  | 'file-extensions'
  | 'top-ja4'
  | 'waf'
  | 'waf/events'
  | 'top-ips'
  | 'top-referers'
  | 'top-cached-urls'
  | 'top-uncached-urls'
  | 'status-series'
  | 'latency'
  | 'latency-timeseries'
  | 'origin'
  | 'origin-servers'
  | 'origin-timeseries';

// ── Kubernetes ──────────────────────────────────────────────────────────────

export interface KubernetesVersion {
  version: string;
  is_default: boolean;
  min_cpu: number;
  min_ram_mb: number;
}

export interface KubernetesPlan {
  id: string;
  name: string;
  cpu: number;
  ram: number;
  storage: number;
  location_id?: number | null;
  price_per_hour: number;
  /** Hourly price with the active discount; null when there is no discount. price_per_hour stays the list price. */
  effective_price_per_hour?: number | null;
  discount_percent?: number | null;
  discount_label?: string | null;
  /** True for spot plans: cheaper, and the nodes can be interrupted and deleted. */
  spot?: boolean;
}

export interface KubernetesCluster {
  uuid: string;
  name: string;
  label?: string;
  status: string;
  version: string;
  ha_control_plane: boolean;
  api_endpoint: string;
  pod_cidr: string;
  service_cidr: string;
  billing_type: string;
  location: KubernetesLocation;
  network?: KubernetesNetwork;
  node_pools: NodePool[];
  worker_count: number;
  node_pool_count: number;
  created_at: string;
  credential?: KubernetesCredential;
}

export interface KubernetesCredential {
  generation: number;
  issued_at?: string | null;
  expires_at?: string | null;
  regenerating: boolean;
  revoke_pending: boolean;
  legacy_valid_until?: string | null;
}

export interface KubeconfigRegenerateResponse {
  detail: string;
  mode: 'init' | 'regenerate';
  base_generation: number;
}

export interface KubernetesLocation {
  location_name: string;
  description: string;
}

export interface KubernetesNetwork {
  name: string;
  ip_range: string;
  prefix: number;
}

export interface NodePool {
  uuid: string;
  name: string;
  desired_nodes: number;
  min_nodes: number;
  max_nodes: number;
  auto_scale: boolean;
  plan: NodePoolPlan;
  nodes: Node[];
}

export interface NodePoolPlan {
  name: string;
}

export interface Node {
  vps_name: string;
  vps_status: string;
  k8s_status: string;
  floating_ip?: string;
  private_ip?: string;
}

export interface KubernetesAddon {
  name: string;
  slug: string;
  description: string;
  category: string;
  helm_repo_name: string;
  helm_repo_url: string;
  helm_chart: string;
  default_version: string;
  namespace: string;
  icon_url?: string;
  documentation_url?: string;
  keywords?: string[];
  min_k8s_version?: string;
}

export interface InstalledAddon {
  uuid: string;
  status: string;
  installed_version: string;
  addon: {
    name: string;
    slug: string;
  };
  installed_at: string;
}

export interface KubernetesLB {
  uuid: string;
  name: string;
  status: string;
  floating_ip_address: string;
}

export interface KubernetesClusterResponse {
  detail?: string;
  uuid?: string;
}

export interface NodePoolResponse {
  detail?: string;
  uuid?: string;
}

export interface CreateKubernetesClusterRequest {
  project_id: string;
  name: string;
  location_name: string;
  version?: string;
  ha_control_plane: boolean;
  node_pools: CreateNodePoolConfig[];
  network?: ClusterNetworkConfig;
  allocate_ipv4?: boolean;
  allocate_ipv6?: boolean;
}

export interface CreateNodePoolConfig {
  name: string;
  plan: string;
  count: number;
}

export interface ClusterNetworkConfig {
  network_id?: string;
  node_cidr?: string;
  pod_cidr?: string;
  service_cidr?: string;
}

export interface UpdateKubernetesClusterRequest {
  name?: string;
  label?: string;
}

export interface CreateNodePoolRequest {
  name: string;
  plan: string;
  count: number;
  auto_scale: boolean;
  labels?: Record<string, string>;
  taints?: NodeTaint[];
}

export interface NodeTaint {
  key: string;
  value: string;
  effect: string;
}

export interface UpdateNodePoolRequest {
  name?: string;
  desired_nodes?: number;
  min_nodes?: number;
  max_nodes?: number;
  auto_scale?: boolean;
  labels?: Record<string, string>;
  taints?: NodeTaint[];
}

export interface InstallAddonRequest {
  custom_values?: Record<string, unknown>;
}

/** 1h (default), 3h, 6h, 12h, 24h, 3d, 7d or 30d. */
export type KubernetesMetricsTimeRange = '1h' | '3h' | '6h' | '12h' | '24h' | '3d' | '7d' | '30d';

export interface KubernetesMetrics {
  start: number;
  end: number;
  step: number;
  /** Series name to [unix time, value] pairs. */
  metrics: Record<string, Array<[number, number]>>;
}

// ── Pricing ─────────────────────────────────────────────────────────────────

export interface PricingResponse {
  vps: VPSPricing;
  baremetal?: BaremetalPricing;
}

export interface VPSPricing {
  locations: LocationPricing[];
  templates: VPSTemplate[];
}

export interface LocationPricing {
  location_name: string;
  description: string;
  clusters: PricingCluster[];
}

export interface PricingCluster {
  cluster_name: string;
  plans: VPSPlan[];
}

export interface BaremetalPricing {
  locations: BaremetalLocationPricing[];
}

export interface BaremetalLocationPricing {
  location_name: string;
  description: string;
  baremetal_models: BaremetalModelPrice[];
}

export interface BaremetalModelPrice {
  model_name: string;
  cpu: number;
  cpu_specs: string;
  ram_size: string;
  ram_type: string;
  disk_size: string;
  disk_type: string;
  port: string;
  price: number;
  setup: number;
  /** Billing periods the model is sold for. A period is sold only if its row exists. */
  prices?: BaremetalPeriodPrice[];
  /** @deprecated Always 0.0; see prices[].discount_percent. */
  discount_value?: number;
  /** @deprecated Always `fixed`. */
  discount_type?: string | null;
  stock_available: boolean;
}

// ── DDoS ────────────────────────────────────────────────────────────────────

export interface DDoSAttack {
  attack_id: number;
  ip_address: string;
  start_time: string;
  duration: number | null;
  packets_second_peak: number | null;
  gbps_peak?: number | null;
  /** @deprecated Not returned by the API; see gbps_peak. */
  bytes_second_peak?: number;
  status: string | null;
  description: string | null;
}

// ── AI Gateway ─────────────────────────────────────────────────────────────

export interface ChatMessage {
  role: string;
  content: unknown;
  name?: string;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
}

export interface ToolCall {
  id: string;
  type: string;
  function: FunctionCall;
}

export interface FunctionCall {
  name: string;
  arguments: string;
}

export interface Tool {
  type: string;
  function: ToolFunction;
}

export interface ToolFunction {
  name: string;
  description?: string;
  parameters?: unknown;
}

export interface ChatCompletionRequest {
  /** Model in "provider/model_id" format, e.g. "openai/gpt-4o". */
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  top_p?: number;
  n?: number;
  stream?: boolean;
  stop?: string | string[];
  max_tokens?: number;
  presence_penalty?: number;
  frequency_penalty?: number;
  user?: string;
  tools?: Tool[];
  tool_choice?: unknown;
  response_format?: Record<string, unknown>;
}

export interface CompletionUsage {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
}

export interface ChatCompletionChoice {
  index: number;
  message: ChatMessage;
  finish_reason: string | null;
}

export interface ChatCompletionResponse {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: ChatCompletionChoice[];
  usage?: CompletionUsage;
}

export interface DeltaContent {
  role?: string;
  content?: string;
  tool_calls?: ToolCall[];
}

export interface ChatCompletionDelta {
  index: number;
  delta: DeltaContent;
  finish_reason: string | null;
}

export interface ChatCompletionChunk {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: ChatCompletionDelta[];
  usage?: CompletionUsage;
}

export interface ModelPricing {
  input_per_million_tokens: string;
  output_per_million_tokens: string;
  currency: string;
}

export interface ModelCapabilities {
  streaming: boolean;
  vision: boolean;
  tools: boolean;
}

export interface ModelLimits {
  max_context_tokens: number;
  max_output_tokens: number;
}

export interface ModelInfo {
  id: string;
  object: string;
  owned_by: string;
  pricing: ModelPricing;
  capabilities: ModelCapabilities;
  limits: ModelLimits;
}

export interface ModelListResponse {
  object: string;
  data: ModelInfo[];
}

// ── NAT Gateway ─────────────────────────────────────────────────────────────

export interface NATGatewayPlan {
  name: string;
  description?: string;
  price_per_hour: number;
  bandwidth_mbps: number;
  connections_per_second: number;
}

export interface NATGatewayLocationPlans {
  location_name: string;
  location_description: string;
  plans: NATGatewayPlan[];
}

export interface NATGatewayFloatingIP {
  address: string;
  netmask?: string;
  type: string;
  rdns?: string;
}

export interface NATGateway {
  uuid: string;
  name: string;
  label?: string;
  status: string;
  plan_name: string;
  location_name: string;
  project_id: number;
  project_name?: string;
  network_id: number;
  network_name?: string;
  network_cidr?: string;
  private_ip?: string;
  monthly_charges?: number;
  floating_ips?: NATGatewayFloatingIP[];
  protected: boolean;
  created_at: string;
}

export interface CreateNATGatewayRequest {
  name: string;
  label?: string;
  plan_name: string;
  network_id: number;
  project_id?: number;
}

export interface UpdateNATGatewayRequest {
  name?: string;
  label?: string;
}

// ── Object Storage ──────────────────────────────────────────────────────────

export interface ObjectStorageTierSummary {
  uuid: string;
  slug: string;
  name: string;
  media: string;
}

export interface ObjectStorageTier extends ObjectStorageTierSummary {
  location_id: number;
  location_name: string;
  location_description?: string;
  region: string;
  endpoint: string;
  prices: {
    storage_gb_month: number;
    egress_gb: number;
    class_a_per_1k: number;
    class_b_per_1k: number;
  };
  free_tier: {
    storage_gb_month: number;
    egress_gb: number;
    requests: number;
  };
  accepting_new: boolean;
}

export interface ObjectStorageBucket {
  uuid: string;
  name: string;
  /** pending, active, suspended, blocked, error or deleting */
  status: string;
  suspend_reason?: string | null;
  write_blocked: boolean;
  error_message?: string | null;
  project_id: number | null;
  tier: ObjectStorageTierSummary;
  location_name: string;
  region: string;
  endpoint: string;
  /** off, enabled or suspended */
  versioning: string;
  protected: boolean;
  size_bytes: number;
  objects_count: number;
  usage_updated_at: string | null;
  monthly_charges: number;
  cdn_connected: boolean;
  /** Object Lock state: chosen when the bucket is created, never added later. */
  object_lock: ObjectStorageObjectLock;
  /**
   * The last delete left versions protected by Object Lock (retention or legal hold): the
   * bucket stays and keeps being billed until they expire. Cleared by the next delete.
   */
  locked_content_kept: boolean;
  /** Encryption at rest (SSE-S3); null until the bucket default is applied. */
  encryption?: ObjectStorageBucketEncryption | null;
}

/**
 * Encryption at rest of a bucket. scope new_objects: objects written before the bucket default
 * may still be stored unencrypted (older buckets until they are re-encrypted).
 */
export interface ObjectStorageBucketEncryption {
  algorithm: 'AES256';
  scope: 'all_objects' | 'new_objects';
}

/**
 * An Object Lock default retention. governance: keys with bypass_governance can still delete
 * early; compliance: nobody can delete or shorten it before the date. Set exactly one of days
 * or years.
 */
export interface ObjectStorageLockRetention {
  mode: 'governance' | 'compliance';
  days?: number | null;
  years?: number | null;
}

export interface ObjectStorageObjectLock {
  enabled: boolean;
  /** Null when the bucket has no default retention. */
  default_retention: ObjectStorageLockRetention | null;
}

export interface ObjectStorageBucketUsage {
  period: string;
  since: string;
  until: string;
  storage_gib_hours: number;
  storage_gib_month: number;
  egress_bytes: number;
  cdn_bytes: number;
  class_a_requests: number;
  class_b_requests: number;
  class_b_cdn_requests: number;
}

export interface ObjectStorageBucketCDN {
  /** connecting, connected, disconnecting, error or disconnected */
  status: string;
  zone_uuid: string;
  zone_name: string;
  domain: string;
  custom_domain: string | null;
  zone_status: string;
  origin_uuid: string;
  origin_enabled: boolean;
}

export interface ObjectStorageBucketDetail extends ObjectStorageBucket {
  active_at: string | null;
  last_billed_time: string | null;
  connection: {
    endpoint: string;
    region: string;
    path_style_url: string;
    virtual_host_url: string;
  };
  /** Null when usage metrics are temporarily unavailable. */
  usage: ObjectStorageBucketUsage | null;
  /** Null when no CDN origin serves the bucket. */
  cdn: ObjectStorageBucketCDN | null;
  /** Outgoing replication and number of incoming ones. */
  replication?: ObjectStorageBucketReplication | null;
}

export interface ListObjectStorageParams {
  project_id?: number;
  /** Tier uuid or slug. */
  tier?: string;
}

export interface CreateObjectStorageBucketRequest {
  name: string;
  /** Tier uuid or slug, for example "infrequent_access". */
  tier: string;
  project_id?: number;
  /** Do not send false together with object_lock: Object Lock implies versioning. */
  versioning?: boolean;
  /**
   * Create the bucket with Object Lock (WORM). Only possible now, never later. The bucket keeps
   * versioning enabled and is created with deletion protection on.
   */
  object_lock?: boolean;
  /** Default retention of new objects (only with object_lock). */
  object_lock_default?: ObjectStorageLockRetention | null;
  /** Must be true with object_lock: you accept the Object Lock terms. */
  accept_object_lock_terms?: boolean;
}

export interface SetObjectStorageObjectLockRequest {
  /** The new default retention, or null to remove it (a compliance rule can only be kept or lengthened). */
  default_retention: ObjectStorageLockRetention | null;
  /** Required (true) when the change turns compliance on or lengthens the retention. */
  accept_object_lock_terms?: boolean;
}

export interface DeleteObjectStorageBucketOptions {
  /** Purge every object and version first. */
  force?: boolean;
  /**
   * With force, on a bucket with Object Lock: also delete the versions under governance
   * retention. Versions under compliance or a legal hold are always kept.
   */
  bypass_governance?: boolean;
}

export interface CreateObjectStorageBucketResponse {
  detail: string;
  uuid: string;
  name: string;
  status: string;
  project_id: number;
  tier: ObjectStorageTierSummary;
  region: string;
  endpoint: string;
  object_lock: ObjectStorageObjectLock;
}

export interface UpdateObjectStorageBucketRequest {
  /** enabled or suspended */
  versioning?: string;
  protected?: boolean;
}

export interface ObjectStorageBucketScope {
  uuid: string;
  name: string;
}

export interface ObjectStorageAccessKey {
  uuid: string;
  name: string;
  access_key_id: string;
  /** read_write or read_only */
  permission: string;
  /** Null means every bucket of the project in the key's tier. */
  bucket_scope: ObjectStorageBucketScope[] | null;
  project_id: number | null;
  tier: ObjectStorageTierSummary;
  region: string;
  endpoint: string;
  /** pending, active, suspended, error or deleting */
  status: string;
  expires_at: string | null;
  /** read_write keys only: may delete versions under governance retention. */
  bypass_governance: boolean;
}

export interface CreateObjectStorageAccessKeyRequest {
  name: string;
  /** Tier uuid or slug. */
  tier: string;
  /** read_write or read_only */
  permission: string;
  project_id?: number;
  /** Limit the key to these buckets; omit for every bucket of the project in the tier. */
  bucket_uuids?: string[];
  /** ISO 8601 date time in the future. */
  expires_at?: string;
  /**
   * read_write keys only: the key may delete versions under governance retention (sending
   * x-amz-bypass-governance-retention: true). Can be changed later with updateKey.
   */
  bypass_governance?: boolean;
}

export interface UpdateObjectStorageAccessKeyRequest {
  /** 1 to 100 characters. */
  name?: string;
  /** read_write or read_only */
  permission?: 'read_write' | 'read_only';
  /** Limit the key to these buckets (1 to 20, live buckets of the key's project and tier). Not with all_buckets. */
  bucket_uuids?: string[];
  /** Every bucket of the key's project in its tier, including future ones. Not with bucket_uuids. */
  all_buckets?: boolean;
  /** read_write keys only. To turn a bypass key into read_only send false here too. */
  bypass_governance?: boolean;
}

export interface CreateObjectStorageAccessKeyResponse extends ObjectStorageAccessKey {
  detail: string;
  /** Returned only once, on creation. */
  secret_access_key: string;
}

export interface ObjectStorageFreeTierItem {
  included: number;
  used: number | null;
}

export interface ObjectStorageTierUsage {
  tier: ObjectStorageTierSummary;
  storage_gib_hours: number | null;
  storage_gib_month: number | null;
  egress_bytes: number | null;
  cdn_bytes: number | null;
  class_a_requests: number | null;
  class_b_requests: number | null;
  class_b_cdn_requests: number | null;
  cost: number;
  projected_cost: number;
  free_tier: {
    storage_gb_month: ObjectStorageFreeTierItem;
    egress_gb: ObjectStorageFreeTierItem;
    requests: ObjectStorageFreeTierItem;
  };
}

export interface ObjectStorageBucketUsageRow {
  uuid: string;
  name: string;
  status: string;
  project_id: number | null;
  tier_uuid: string;
  storage_gib_hours: number | null;
  storage_gib_month: number | null;
  egress_bytes: number | null;
  cdn_bytes: number | null;
  class_a_requests: number | null;
  class_b_requests: number | null;
  class_b_cdn_requests: number | null;
  cost: number;
}

export interface ObjectStorageUsage {
  period: string;
  since: string;
  until: string;
  metrics_available: boolean;
  total_cost: number;
  projected_cost: number;
  tiers: ObjectStorageTierUsage[];
  buckets: ObjectStorageBucketUsageRow[];
  available_months: string[];
}

export interface ObjectStorageUsageParams extends ListObjectStorageParams {
  /** YYYY-MM, default the current month. */
  period?: string;
}

export interface ObjectStorageLifecycleTag {
  key: string;
  value: string;
}

/** Limits a rule to part of the bucket; absent fields mean the whole bucket. */
export interface ObjectStorageLifecycleFilter {
  /** A leading "/" is removed by the API. */
  prefix?: string | null;
  tags?: ObjectStorageLifecycleTag[] | null;
  object_size_greater_than?: number | null;
  object_size_less_than?: number | null;
}

/**
 * One lifecycle rule. id: 1 to 64 letters, numbers, dots, hyphens and underscores, unique,
 * not starting with "cubepath-". At least one action.
 */
export interface ObjectStorageLifecycleRule {
  id: string;
  enabled: boolean;
  filter?: ObjectStorageLifecycleFilter | null;
  /** days (1 to 36500), date ("YYYY-MM-DD", after today UTC) or expired_object_delete_marker. */
  expiration?: { days?: number | null; date?: string | null; expired_object_delete_marker?: boolean | null } | null;
  noncurrent_version_expiration?: { noncurrent_days: number; newer_noncurrent_versions?: number | null } | null;
  /** 1 to 7 days (incomplete uploads are aborted after 7 days anyway). */
  abort_incomplete_multipart_upload?: { days_after_initiation: number } | null;
}

export interface ObjectStorageLifecycle {
  bucket_uuid: string;
  /** none, pending, active, paused (bucket blocked or on hold) or error. */
  status: string;
  rules: ObjectStorageLifecycleRule[];
  platform_rules: Record<string, unknown>[];
  generation: number;
  /** The rules are applied once this reaches generation. */
  applied_generation: number;
  error: string | null;
  updated_at: string | null;
  notes: string[];
}

export interface ObjectStorageLifecycleChange {
  detail: string;
  /** Absent when nothing changed. */
  generation?: number;
  notes?: string[];
}

// ── Object Storage replication ──────────────────────────────────────────────

/**
 * Where a replication writes: another CubePath bucket of the same tier (grant_token is needed
 * when it belongs to another organization) or an external S3 compatible bucket over HTTPS on
 * port 443. Fields of the other type are refused by the API.
 */
export interface ObjectStorageReplicationDestinationInput {
  type: 'cubepath' | 'external';
  /** cubepath: the destination bucket uuid. */
  bucket_uuid?: string;
  /** cubepath: the one use grant of the destination owner (another organization only). */
  grant_token?: string;
  /** external: informative, default "other". */
  provider?: 'aws' | 'wasabi' | 'other';
  /** external: public HTTPS host of the provider, optionally with ":443" (no scheme nor path). */
  endpoint?: string;
  /** external: 1 to 64 lowercase letters, numbers and hyphens. */
  region?: string;
  /** external: the destination bucket name. */
  bucket?: string;
  /** external: default "auto". */
  path_style?: 'auto' | 'on' | 'off';
  access_key_id?: string;
  /** Never returned by the API. */
  secret_access_key?: string;
}

/** Filter by prefix or by tags, not both. Delete markers cannot be replicated with a tag filter. */
export interface CreateObjectStorageReplicationRequest {
  source_bucket_uuid: string;
  destination: ObjectStorageReplicationDestinationInput;
  prefix?: string | null;
  /** 1 to 10 tags with unique keys; objects must carry all of them. */
  tags?: ObjectStorageLifecycleTag[] | null;
  /** Default false. */
  delete_marker_replication?: boolean;
  /** Default false. */
  delete_replication?: boolean;
  /** Default true: copy the objects the bucket already holds. */
  existing_objects?: boolean;
}

export interface CreateObjectStorageReplicationResponse {
  detail: string;
  uuid: string;
  /** "pending" until the replication is configured. */
  status: string;
}

/**
 * At least one field. Omitted fields are kept; prefix: null and tags: null remove the filter.
 * enabled: false pauses the replication and true resumes it. destination rotates the
 * credentials of an external destination (both fields).
 */
export interface UpdateObjectStorageReplicationRequest {
  enabled?: boolean;
  prefix?: string | null;
  tags?: ObjectStorageLifecycleTag[] | null;
  delete_marker_replication?: boolean;
  delete_replication?: boolean;
  existing_objects?: boolean;
  destination?: { access_key_id: string; secret_access_key: string };
}

export interface ListObjectStorageReplicationsParams {
  /** outgoing, incoming or all (default). */
  direction?: 'outgoing' | 'incoming' | 'all';
  /** Only the replications whose source (outgoing) or destination (incoming) is this bucket. */
  bucket_uuid?: string;
}

export interface ObjectStorageReplicationSource {
  /** Null for an incoming replication of another organization. */
  bucket_uuid: string | null;
  bucket_name: string | null;
  project_id: number | null;
  organization_name: string | null;
  same_organization: boolean;
}

export interface ObjectStorageReplicationCubePathDestination {
  type: 'cubepath';
  bucket_uuid: string | null;
  bucket_name: string | null;
  /** Only when the destination is in the caller's organization. */
  project_id: number | null;
  organization_name: string | null;
  same_organization: boolean;
}

export interface ObjectStorageReplicationExternalDestination {
  type: 'external';
  provider: string | null;
  endpoint: string | null;
  region: string | null;
  bucket: string | null;
  path_style: string;
  /** Masked: "****" and the last 4 characters. */
  access_key_id: string | null;
}

export type ObjectStorageReplicationDestination =
  | ObjectStorageReplicationCubePathDestination
  | ObjectStorageReplicationExternalDestination;

export interface ObjectStorageReplicationRules {
  enabled: boolean;
  prefix: string | null;
  tags: ObjectStorageLifecycleTag[];
  delete_marker_replication: boolean;
  delete_replication: boolean;
  existing_objects: boolean;
}

/** Copy of the existing objects. The counters add up over every attempt and resync. */
export interface ObjectStorageReplicationBackfill {
  /** none, queued, running, completed or failed. */
  status: string;
  started_at: string | null;
  finished_at: string | null;
  objects: number;
  bytes: number;
  failed_objects: number;
}

export interface ObjectStorageReplicationMetrics {
  replicated_bytes_24h: number | null;
  replicated_objects_24h: number | null;
  failed_objects_1h: number | null;
  queued_objects: number | null;
  queued_bytes: number | null;
  last_sample_at: string | null;
  /** External destinations only (billed as egress of the source bucket). */
  egress_bytes_month: number | null;
}

export interface ObjectStorageReplication {
  uuid: string;
  /** pending, active, paused, suspended, error or deleting. */
  status: string;
  /** customer, org, abuse, admin, source_blocked, dest_revoked or null. */
  pause_reason: string | null;
  direction: 'outgoing' | 'incoming';
  source: ObjectStorageReplicationSource;
  destination: ObjectStorageReplicationDestination;
  rules: ObjectStorageReplicationRules;
  /** unknown, ok, lagging or failing. */
  health: string;
  health_reason: string | null;
  health_checked_at: string | null;
  backfill: ObjectStorageReplicationBackfill;
  error_message: string | null;
  created_at: string | null;
  active_at: string | null;
}

export interface ObjectStorageReplicationDetail extends ObjectStorageReplication {
  /** Null when no sample is available yet. */
  metrics: ObjectStorageReplicationMetrics | null;
}

/** Replication summary of a bucket, in getBucket. */
export interface ObjectStorageBucketReplication {
  outgoing: ObjectStorageReplication | null;
  incoming_count: number;
}

export interface CreateObjectStorageReplicationGrantRequest {
  /** Up to 255 characters. */
  note?: string | null;
  /** 1 to 30, default 7. */
  expires_in_days?: number;
}

export interface ObjectStorageReplicationGrant {
  uuid: string;
  token_prefix: string;
  note: string | null;
  status: 'open' | 'used' | 'expired' | 'revoked';
  expires_at: string | null;
  used_at: string | null;
  revoked_at: string | null;
  created_at: string | null;
}

export interface CreateObjectStorageReplicationGrantResponse {
  detail: string;
  uuid: string;
  /** Only returned by this call: share it with the organization that will replicate. */
  token: string;
  token_prefix: string;
  bucket_uuid: string;
  note: string | null;
  expires_at: string;
}

// ── Object Storage event notifications ──────────────────────────────────────

export type ObjectStorageEventType = 'object.created' | 'object.removed' | 'object.tagging';

/**
 * Where bucket events are delivered: a signed webhook or a Cloud Alerts channel (Slack or
 * Discord). The webhook URL is never returned in clear.
 */
export interface ObjectStorageEventDestination {
  uuid: string;
  name: string;
  type: 'webhook' | 'notificator';
  url_masked: string | null;
  notificator: { id: string; name: string; type: string } | null;
  payload_format: 'cubepath' | 's3';
  status: 'active' | 'disabled' | 'auto_disabled' | 'deleted';
  disabled_reason: 'user' | 'failing' | 'admin' | 'abuse' | null;
  /** Until when the secret before the last rotation still signs. */
  previous_secret_expires_at: string | null;
  last_success_at: string | null;
  last_failure_at: string | null;
  last_error: string | null;
  rules_count: number;
  created_at: string | null;
}

/** Answer of create and rotate-secret, the only calls that return the signing secret. */
export interface ObjectStorageEventDestinationSecret {
  destination: ObjectStorageEventDestination;
  /** whsec_..., null for a channel destination. */
  signing_secret: string | null;
  /** Only in a rotation: the previous secret signs until then. */
  previous_secret_expires_at?: string;
}

export interface CreateObjectStorageEventDestinationRequest {
  name: string;
  type: 'webhook' | 'notificator';
  /** Webhook URL (https). */
  url?: string | null;
  /** Cloud Alerts channel of a "notificator" destination. */
  notificator_id?: string | null;
  payload_format?: 'cubepath' | 's3';
}

export interface UpdateObjectStorageEventDestinationRequest {
  name?: string;
  url?: string;
  payload_format?: 'cubepath' | 's3';
  enabled?: boolean;
}

export interface ListObjectStorageEventDeliveriesParams {
  status?: 'success' | 'failed' | 'dead';
  /** 1 to 200, default 50. */
  limit?: number;
  /** Unix milliseconds (exclusive): pass next_before of the previous page. */
  before?: number;
}

/** One delivery attempt. status: success, failed (retried later) or dead (given up). */
export interface ObjectStorageEventDelivery {
  ts: string;
  ts_ms: number;
  event_id: string;
  delivery_id: string;
  event_type: string;
  bucket_uuid: string;
  /** null for a bucket no longer in the organization. */
  bucket_name: string | null;
  rule_uuid: string;
  object_key: string;
  attempt: number;
  status: 'success' | 'failed' | 'dead';
  http_status: number;
  latency_ms: number;
  /** "" on success. */
  error: string;
}

/** A page of the delivery history, newest first. */
export interface ObjectStorageEventDeliveries {
  deliveries: ObjectStorageEventDelivery[];
  /** Pass as `before` for the next (older) page; null on the last page. */
  next_before: number | null;
}

export interface ObjectStorageEventRule {
  uuid: string;
  name: string;
  bucket_uuid: string;
  destination: { uuid: string; name: string; type: 'webhook' | 'notificator' } | null;
  events: ObjectStorageEventType[];
  prefix: string;
  suffix: string;
  enabled: boolean;
  /** "pending" until applied to the bucket, then "active". */
  status: 'pending' | 'active' | 'error' | 'deleted';
  error_message: string | null;
  created_at: string | null;
}

export interface CreateObjectStorageEventRuleRequest {
  name: string;
  destination_uuid: string;
  events: ObjectStorageEventType[];
  prefix?: string;
  suffix?: string;
  enabled?: boolean;
}

export type UpdateObjectStorageEventRuleRequest = Partial<CreateObjectStorageEventRuleRequest>;

// ── Metrics (GraphQL) ───────────────────────────────────────────────────────

export type MetricsTimeRange = 'H1' | 'H3' | 'H6' | 'H12' | 'H24' | 'D3' | 'D7' | 'D30';

export interface MetricPoint {
  /** Unix time. */
  ts: number;
  value: number;
}

export interface MetricSeries {
  name: string;
  unit: string;
  points: MetricPoint[];
}

export interface MetricsResult {
  start: number;
  end: number;
  step: number;
  series: MetricSeries[];
}

/**
 * Chart series of one Object Storage bucket (GraphQL `objectStorageBucket`). storage: size_bytes,
 * objects (hourly); traffic: egress_bytes, cdn_bytes, ingress_bytes, class_a_requests,
 * class_b_requests, free_requests; responses: responses_2xx, responses_3xx, responses_4xx,
 * responses_5xx, responses_429, responses_other. Traffic and responses are totals per step,
 * not rates.
 */
export interface ObjectStorageBucketMetrics {
  uuid: string;
  name: string;
  /** Unix time of the newest size sample, null before the first one. */
  storageMeasuredAt: number | null;
  storage: MetricsResult;
  traffic: MetricsResult;
  responses: MetricsResult;
}

export interface BandwidthUsage {
  inBytes: number;
  outBytes: number;
  totalBytes: number;
  periodStart: number;
  periodEnd: number;
}

// ── Managed Databases ───────────────────────────────────────────────────────

/** One of the names `listEngines` returns. */
export type ManagedDatabaseEngine = 'mysql' | 'postgresql' | 'valkey' | 'clickhouse' | 'kafka';

export interface ManagedDatabasePlan {
  uuid: string;
  name: string;
  description?: string | null;
  engine: string;
  /** vCPU, memory and storage are per node (replica). */
  cpu: number;
  memory_gb: number;
  storage_gb: number;
  max_replicas: number;
  /** Per node per hour. */
  price_per_hour: number;
  /** Engine versions an instance on the plan can be created with, newest first (the first is the default). */
  versions?: string[];
  /**
   * Limits of the plan that matter to a customer (max_partitions, max_partitions_per_topic, producer_byte_rate,
   * consumer_byte_rate, max_table_num_to_throw); a value is null when the plan sets none.
   */
  limits?: Record<string, number | null>;
}

export interface ManagedDatabaseLocationPlans {
  location_name: string;
  location_description?: string | null;
  plans: ManagedDatabasePlan[];
}

export interface ManagedDatabaseSummary {
  uuid: string;
  project_id: number;
  name: string;
  label?: string | null;
  engine: string;
  version: string;
  /** provisioning, active, updating, scaling, backing_up, restoring, degraded, suspended, error or deleting */
  status: string;
  /** Null until the database is provisioned. */
  endpoint_host?: string | null;
  endpoint_port?: number | null;
  replicas: number;
  protected?: boolean;
  /** Networks typed for this database (IPv4 or IPv6 CIDRs); null when none were typed. */
  allowed_cidrs?: string[] | null;
  /** Uuids of the Managed Lists of kind ip that also allow connections; [] when none. */
  allowed_cidr_lists?: string[];
  /** What the firewall applies: the typed networks plus the items of the lists. null means any address. */
  allowed_cidrs_effective?: string[] | null;
}

/** A range of offsets of one partition that the backup did not have. */
export interface RestoreReportGap {
  partition: number;
  from_offset: number;
  to_offset: number;
}

/** What the restore did with one Apache Kafka topic. */
export interface RestoreReportTopic {
  name: string;
  records?: number | null;
  retention_ms_original?: number | null;
  retention_ms_final?: number | null;
  /** True when the retention was lengthened so the restored records are not deleted at once. */
  retention_extended: boolean;
  gaps: RestoreReportGap[];
}

/** Result of an Apache Kafka restore: the gaps of the backup and the final retention of each topic. */
export interface RestoreReport {
  summary: string;
  topics: RestoreReportTopic[];
  warnings: string[];
}

export interface ManagedDatabase extends ManagedDatabaseSummary {
  topology: string;
  plan: ManagedDatabasePlan;
  location: { id: number; location_name: string; description?: string | null };
  backup_enabled?: boolean;
  backup_schedule_cron?: string | null;
  backup_retention_days?: number;
  /** Hour (UTC) of the daily full backup. */
  backup_hour_utc?: number | null;
  /** Lowest exact engine version among the active servers; `version` stays the series chosen at creation. */
  engine_version?: string | null;
  /** Host for reads; null for engines without one, such as ClickHouse and Kafka. */
  read_host?: string | null;
  billing_type: string;
  updated_at: string;
  /** Set on a finished Apache Kafka restore: the gaps of the backup and the final retention of each topic. */
  restore_report?: RestoreReport | null;
}

export interface CreateManagedDatabaseRequest {
  project_id: number;
  /** 2-60 chars: lowercase letters, digits and hyphens. */
  name: string;
  engine: ManagedDatabaseEngine;
  /** One of the versions of the plan (`plan.versions`). */
  version: string;
  /** The plan also sets the location. */
  plan_uuid: string;
  /** Number of servers: 1 by default, or 3 for high availability (see `node_counts` of the engine). */
  replicas?: number;
  topology?: string;
  /** Backups are always on: hour_utc (0-23) is chosen for you when omitted; retention_days is 1-30 (1-25 for ClickHouse and Kafka). */
  backup?: { hour_utc?: number; retention_days?: number };
  /**
   * Networks that can connect (IPv4 or IPv6 CIDR, at most 256; private, loopback, link-local and carrier-grade NAT
   * ranges are refused). Omit it, and the lists, to leave the database open to any address.
   * The typed networks plus the items of `allowed_cidr_lists` are at most 256.
   */
  allowed_cidrs?: string[] | null;
  /** Uuids of your own Managed Lists of kind ip (at most 10); their items are allowed as well. */
  allowed_cidr_lists?: string[] | null;
}

export interface CreateManagedDatabaseResponse {
  detail: string;
  uuid: string;
  name: string;
  engine: string;
  version: string;
  status: string;
}

export interface UpdateManagedDatabaseRequest {
  name?: string;
  label?: string;
  /** Backups cannot be turned off. */
  backup?: { hour_utc?: number; retention_days?: number };
  /**
   * Replaces the typed networks that can connect; it must not be empty unless lists are given. null clears the typed
   * part; the database opens to any address again only when no list is left either. Leave it out to keep it.
   */
  allowed_cidrs?: string[] | null;
  /** Replaces the Managed Lists (uuids, at most 10). null or [] clears them; leave it out to keep them. */
  allowed_cidr_lists?: string[] | null;
}

/** Exactly one of replicas (horizontal) or plan_uuid (vertical). */
export interface ScaleManagedDatabaseRequest {
  replicas?: number;
  plan_uuid?: string;
  /** Must be true to go from 3 servers to 1 in Apache Kafka, because every topic then keeps a single copy of its data. */
  confirm_data_redundancy_loss?: boolean;
}

export interface ScaleManagedDatabaseResponse {
  detail: string;
  uuid: string;
  replicas?: number | null;
  plan?: string | null;
}

/**
 * One address a client connects to. role is primary, read, bootstrap (Kafka: the address that finds the brokers),
 * broker (Kafka: one server) or schema_registry (Kafka: the Schema Registry, same user and password as Kafka); protocol is mysql, postgresql, redis, clickhouse-native, https or kafka.
 */
export interface ManagedDatabaseEndpoint {
  name: string;
  role: string;
  protocol: string;
  host: string;
  port: number;
  tls: boolean;
}

export interface ManagedDatabaseCredentials {
  /** host, port and uri are the main endpoint (the Kafka uri is the bootstrap host:port). */
  host: string;
  read_host?: string | null;
  port: number;
  username: string;
  password: string;
  /** Connection URI, e.g. mysql://user:pass@host:port. */
  uri: string;
  /** Every address of the database. */
  endpoints?: ManagedDatabaseEndpoint[];
  /** Client settings that are not a host or a port (Kafka: security_protocol and sasl_mechanism). */
  connection_options?: Record<string, string>;
  /** Kafka: https URL of the Schema Registry, from its endpoint (same user and password, HTTP Basic); null if none. */
  schema_registry_url?: string | null;
}

export interface ManagedDatabaseConfigParam {
  /** int, float, enum or str */
  type: string;
  default: unknown;
  requires_restart: boolean;
  description: string;
  value: unknown;
  value_source: string;
  min?: number;
  max?: number;
  enum?: string[];
}

export interface ManagedDatabaseConfig {
  engine: string;
  params: Record<string, ManagedDatabaseConfigParam>;
  note: string;
}

export interface UpdateManagedDatabaseConfigResponse {
  detail: string;
  uuid: string;
  /** Parameters that trigger a brief rolling restart. */
  requires_restart: string[];
}

export interface ManagedDatabaseMetricsParams {
  /** Series names of the engine (connections, cpu, memory, replication_lag_seconds...); default: the list of the engine. */
  metrics?: string[];
  /** 1h (default), 3h, 6h, 12h, 24h, 3d, 7d or 30d. */
  time_range?: string;
}

export interface ManagedDatabaseMetrics {
  start: number;
  end: number;
  step: number;
  metrics: Record<string, Array<[number, number]>>;
}

export interface ManagedDatabaseLogicalDatabase {
  uuid: string;
  name: string;
  /** pending, active, error or deleting */
  status: string;
  created_at?: string | null;
}

export interface CreateLogicalDatabaseResponse {
  detail: string;
  uuid: string;
  name: string;
  status: string;
}

export type ManagedDatabaseAccessLevel = 'read' | 'write' | 'admin';

export interface ManagedDatabaseUser {
  uuid: string;
  username: string;
  status: string;
  /** read, write or admin in ClickHouse; the other engines keep write. */
  access_level?: string;
  /** ClickHouse only: logical databases the user reaches; null means every database. Always null in the other engines. */
  database_scope?: string[] | null;
  /** False for a user created with SQL whose password the platform does not know until a password reset. */
  password_managed?: boolean;
  created_at?: string | null;
}

export interface CreateManagedDatabaseUserRequest {
  username: string;
  /** 12-64 chars; omit to have one generated. */
  password?: string;
  /** ClickHouse only (the other engines refuse it): read, write (default) or admin. */
  access_level?: ManagedDatabaseAccessLevel;
  /** ClickHouse only (MySQL, PostgreSQL, Valkey and Kafka refuse it): the logical databases the user can reach; omit it for every database. */
  database_scope?: string[];
}

export interface CreateManagedDatabaseUserResponse {
  detail: string;
  uuid: string;
  username: string;
  /** Returned only here: store it now. */
  password: string;
  status: string;
}

/** Changes the access of a user (ClickHouse). Set at least one field. */
export interface UpdateManagedDatabaseUserRequest {
  access_level?: ManagedDatabaseAccessLevel;
  /** ClickHouse only: replaces the logical databases the user can reach; null gives the user every database again. */
  database_scope?: string[] | null;
}

/** A user change is applied in the background: follow status. */
export interface UpdateManagedDatabaseUserResponse {
  detail: string;
  uuid: string;
  username: string;
  status: string;
  /** Set in Kafka: a new user has access to nothing until it gets ACL rules. */
  notice?: string | null;
}

// Engines

/** An address kind of an engine. A "<ordinal>" in name stands for the number of a server (Kafka brokers). */
export interface ManagedDatabaseEngineEndpoint {
  name: string;
  role: string;
  protocol: string;
  port: number;
  tls: boolean;
}

export interface ManagedDatabaseEngineFeatures {
  databases: boolean;
  topics: boolean;
  acls: boolean;
  /** Access levels of a user; null when the engine has none. */
  user_levels: string[] | null;
  backups: boolean;
  point_in_time: boolean;
  point_in_time_precision: string | null;
  restore_topics: boolean;
  read_host: boolean;
  failovers: boolean;
  switchover: boolean;
  allowed_cidrs: boolean;
  /** The engine offers a Schema Registry (Kafka). */
  schema_registry: boolean;
}

/** Range of days backups are kept for an engine. */
export interface ManagedDatabaseEngineBackupRetention {
  min: number;
  max: number;
  default: number;
}

/**
 * A tunable parameter of an engine. max is null when it depends on the plan (max_from_plan: vcpu, ram_0.6 or
 * disk_0.8); also_allow lists the values accepted besides the range.
 */
export interface ManagedDatabaseEngineConfigParam {
  type: string;
  default: unknown;
  min?: unknown;
  max?: unknown;
  enum?: unknown[] | null;
  decimals?: number | null;
  max_length?: number | null;
  max_from_plan?: string | null;
  also_allow?: number[] | null;
  requires_restart: boolean;
  description: string;
}

/**
 * A database engine: versions, topology, node counts, endpoints, features and tunable parameters. model is
 * withprimary or leaderless; object_types lists the kinds of objects the API manages for it (database, user, topic,
 * acl).
 */
export interface ManagedDatabaseEngineInfo {
  engine: ManagedDatabaseEngine;
  label: string;
  versions: string[];
  default_version: string | null;
  topology: string;
  model: string;
  node_counts: number[];
  default_port: number;
  endpoints: ManagedDatabaseEngineEndpoint[];
  connection_options: Record<string, string>;
  features: ManagedDatabaseEngineFeatures;
  backup_retention: ManagedDatabaseEngineBackupRetention;
  config: Record<string, ManagedDatabaseEngineConfigParam>;
  object_types: string[];
  alert_metrics: string[];
}

// Backups and restores

/** Confirms that an on-demand backup was started. */
export interface ManagedDatabaseBackupResponse {
  detail: string;
  uuid: string;
}

/** Creates a new database from the backups of an existing one; the original is never touched. */
export interface RestoreManagedDatabaseRequest {
  /** Name of the new database. */
  name: string;
  /**
   * ISO 8601, UTC without offset. PostgreSQL and MySQL restore to the exact second, Valkey to the last backup at or
   * before it, Apache Kafka to the copy cycle closest to it (about 5 minutes); ClickHouse does not restore to a
   * moment and always uses the latest backup. Omit it for the most recent data.
   */
  restore_to_time?: string;
  /** Kafka only: the topics to bring (at most 100, no repeats). Omit it to bring every topic. */
  restore_topics?: string[];
  /** Defaults to the original's. */
  project_id?: number;
  /** Defaults to the original's; it needs the same engine and location, with at least the original's disk. */
  plan_uuid?: string;
}

// Apache Kafka topics and ACL rules

/**
 * An Apache Kafka topic. source is managed (created through the API) or external (created with your own Kafka client
 * and adopted); status is pending, active, error or deleting; replication_factor is the number of servers.
 */
export interface ManagedDatabaseTopic {
  uuid: string;
  name: string;
  partitions: number;
  replication_factor: number;
  retention_ms: number | null;
  retention_bytes: number | null;
  cleanup_policy: string;
  max_message_bytes: number | null;
  source: string;
  status: string;
  created_at?: string | null;
  updated_at?: string | null;
}

/** Creates a topic. An omitted optional field leaves the default. */
export interface CreateManagedDatabaseTopicRequest {
  /** 1 to 249 letters, digits, ".", "_" or "-". */
  name: string;
  /** From 1 to the cap of the plan. */
  partitions: number;
  /** From 3600000 (1 hour) to 31536000000 (365 days). */
  retention_ms?: number;
  /** Per partition and replica, at least 1048576. */
  retention_bytes?: number;
  /** delete (default), compact or compact,delete. */
  cleanup_policy?: string;
  /** From 1024 to 16777216. */
  max_message_bytes?: number;
}

/**
 * Changes a topic; set at least one field. Partitions can only grow. null on retention_ms, retention_bytes or
 * max_message_bytes puts the default of the cluster back.
 */
export interface UpdateManagedDatabaseTopicRequest {
  partitions?: number;
  retention_ms?: number | null;
  retention_bytes?: number | null;
  cleanup_policy?: string;
  max_message_bytes?: number | null;
}

/** Response of a topic creation, change or deletion, applied in the background: follow status. */
export interface ManagedDatabaseTopicChange {
  detail: string;
  uuid: string;
  name: string;
  status: string;
}

/**
 * An Apache Kafka access rule. role is producer, consumer, producer_consumer or admin; the pattern types are literal
 * or prefixed. A null group pattern means the same type and pattern as the topic's. status is pending, active, error
 * or deleting. admin is producer_consumer plus reading the configuration of the matching topics and deleting their
 * consumer groups; it does not create, change or delete topics (use the topics service). With a prefixed pattern every
 * role but consumer can also create topics under the prefix with its own Kafka client.
 */
export interface ManagedDatabaseACL {
  uuid: string;
  user_uuid: string;
  role: string;
  topic_pattern_type: string;
  topic_pattern: string;
  group_pattern_type: string | null;
  group_pattern: string | null;
  status: string;
  created_at?: string | null;
  updated_at?: string | null;
}

/**
 * Creates an access rule of a user on topics and, for the roles that read, on consumer groups. topic_pattern is a
 * topic name (literal) or its start (prefixed), 1 to 249 letters, digits, ".", "_" and "-"; a single "*" with literal
 * means every topic. The group fields only apply to consumer, producer_consumer and admin; omit both to use the
 * topic pattern.
 */
export interface CreateManagedDatabaseACLRequest {
  user_uuid: string;
  role: 'producer' | 'consumer' | 'producer_consumer' | 'admin';
  topic_pattern_type: 'literal' | 'prefixed';
  topic_pattern: string;
  group_pattern_type?: 'literal' | 'prefixed';
  group_pattern?: string;
}

/** Response of an ACL rule creation, applied in the background: follow status. */
export interface ManagedDatabaseACLCreated {
  detail: string;
  uuid: string;
  status: string;
}

// ── DDoS Mitigation ─────────────────────────────────────────────────────────

export interface DDoSProtectedIP {
  network: string;
  /** IPv4 or IPv6 */
  ip_type: string;
  protection_type: string;
  location_name?: string | null;
  location_description?: string | null;
  has_profile?: boolean;
  firewall_rules_count?: number;
}

export interface DDoSProtectedSubnet extends DDoSProtectedIP {
  prefix: number;
  ip_addresses?: Array<{ address: string; has_profile?: boolean; firewall_rules_count?: number }>;
}

export interface DDoSIPList {
  single_ips: DDoSProtectedIP[];
  subnets: DDoSProtectedSubnet[];
  total: number;
}

export interface ListDDoSIPsParams {
  /** IPv4 or IPv6 */
  ip_type?: string;
  location?: string;
  has_profile?: boolean;
}

/**
 * Protection levels are 0-10 (0 = off), except udp_validation_level (0, 1 or 2, see below).
 * tcp_validation_level and tcp_validation_sym_level
 * are mutually exclusive. default_action: 0 FILTER, 1 ACCEPT, 2 DROP. The *_mode fields:
 * 0 off, 1 blacklist, 2 whitelist. Rate limits must be at least 1.
 *
 * A field left out of an update keeps its stored value, so only send what you want to change.
 */
export interface DDoSProtectionProfileSettings {
  tcp_validation_level?: number;
  tcp_validation_sym_level?: number;
  /**
   * 0 off. 1 applies a per-source-IP UDP limit, and only while the protected IP is under a UDP
   * attack (above udp_threshold_pps). 2 is strict: it also learns the sources seen in normal
   * time and, under attack, drops the first packets of sources it has not seen before. Level 2
   * is only accepted with Premium Always-On or Always-On mitigation (see
   * udp_validation_level_2_allowed on the profile). Both levels need udp_threshold_pps > 0.
   */
  udp_validation_level?: number;
  invalid_filter_level?: number;
  fragmented_filter_level?: number;
  amplification_udp_level?: number;
  amplification_tcp_level?: number;
  icmp_rate_limit_level?: number;
  same_packet_size_level?: number;
  stateful_firewall_level?: number;
  default_action?: number;
  country_mode?: number;
  asn_mode?: number;
  prefix_list_mode?: number;
  udp_threshold_pps?: number;
  tcp_threshold_pps?: number;
  tcp_syn_threshold_pps?: number;
  tcp_ack_threshold_pps?: number;
  icmp_threshold_pps?: number;
  udp_threshold_mbps?: number;
  tcp_threshold_mbps?: number;
  tcp_syn_threshold_mbps?: number;
  tcp_ack_threshold_mbps?: number;
  icmp_threshold_mbps?: number;
  syn_flood_threshold?: number;
  syn_flood_block_secs?: number;
  /** 0 or 1 */
  always_on_mitigation?: number;
  /** 0 or 1 */
  symmetric_routing?: number;
  /**
   * Per-source UDP limit used by udp_validation_level 1 and 2: 100 to 65534 and not above
   * udp_threshold_pps. Empty or 0 means the default, udp_threshold_pps / 4 with a minimum of 100.
   * Left unchanged when omitted from an update.
   */
  udp_src_pps?: number;
}

export interface DDoSProtectionProfile extends Required<DDoSProtectionProfileSettings> {
  network: string;
  /** Read only: true when udp_validation_level 2 can be set (the IP has Always-On mitigation). */
  udp_validation_level_2_allowed?: boolean;
}

export interface DDoSCountry {
  iso_code: string;
  name?: string | null;
}

export interface DDoSASN {
  asn: number;
  name?: string | null;
}

export interface DDoSPrefixList {
  uuid: string;
  name: string;
  description?: string | null;
  /** Lists provided by CubePath, read only. */
  is_global?: boolean;
  created_at?: string | null;
  entries_count?: number;
}

export interface CreateDDoSPrefixListRequest {
  name: string;
  description?: string;
}

/**
 * action: 0 DROP, 1 ACCEPT, 2 FILTER, 10-12 FiveM TCP, 15-17 FiveM UDP, 20-21 RDP,
 * 30-31 DNS, 40 Minecraft Java, 50 TLS, 60 rate limit (pps), 61 rate limit (Mbps).
 * protocol: 0 any, 1 ICMP, 6 TCP, 17 UDP. dst_port 0 means any port.
 */
export interface CreateDDoSFirewallRuleRequest {
  network: string;
  protocol: number;
  dst_port: number;
  action: number;
  /** Rate limit values, only for actions 60 and 61. */
  tcp_syn?: number;
  tcp_ack?: number;
  tcp_synack?: number;
  tcp_rst?: number;
  tcp_fin?: number;
  tcp_all?: number;
  udp?: number;
  icmp?: number;
}

export interface DDoSFirewallRule extends Required<CreateDDoSFirewallRuleRequest> {
  id: number;
  action_label: string;
}

export interface DeleteDDoSFirewallRulesParams {
  network: string;
  protocol: number;
  dst_port: number;
}

export interface DDoSTrafficCaptureIP {
  address: string;
  netmask?: string | null;
  network: string;
  location?: string | null;
  assigned_to?: string | null;
}

export interface DDoSTrafficStatsRequest {
  /** ISO 8601. */
  start_time: string;
  end_time: string;
  /** Your IPs to include; empty for all. */
  destination_ips?: string[];
  /** 10s, 30s, 1m (default), 5m, 15m or 1h */
  interval?: string;
}

export interface DDoSTrafficStats {
  start_time: string;
  end_time: string;
  interval: string;
  total_pass: number;
  total_drop: number;
  buckets: Array<{
    timestamp: string;
    pass_count: number;
    drop_count: number;
    pass_bytes: number;
    drop_bytes: number;
    pass_pps: number;
    drop_pps: number;
  }>;
}

export interface DDoSTrafficCaptureRequest {
  start_time: string;
  end_time: string;
  /** One of your protected IPs or subnets. */
  destination_ip: string;
  include_src_ips?: string[];
  exclude_src_ips?: string[];
  include_src_ports?: number[];
  exclude_src_ports?: number[];
  include_dst_ports?: number[];
  exclude_dst_ports?: number[];
  min_src_port?: number;
  max_src_port?: number;
  min_dst_port?: number;
  max_dst_port?: number;
  /** TCP, UDP, ICMP or OTHER */
  include_protocols?: string[];
  exclude_protocols?: string[];
  /** PASS or DROP */
  include_actions?: string[];
  exclude_actions?: string[];
  include_tcp_flags?: string[];
  exclude_tcp_flags?: string[];
  min_packet_len?: number;
  max_packet_len?: number;
  min_ttl?: number;
  max_ttl?: number;
  has_payload?: boolean;
  /** 1-100000, default 20000. */
  limit?: number;
}

export interface DDoSTrafficLog {
  timestamp: string;
  node?: string | null;
  src_ip: string;
  dst_ip: string;
  src_port: number;
  dst_port: number;
  protocol: string;
  action: string;
  mitigation_name?: string | null;
  is_drop: boolean;
  packet_len: number;
  ttl: number;
  sample_rate?: number | null;
  tcp_flags?: string | null;
  icmp_type?: number | null;
  icmp_code?: number | null;
  src_country?: string | null;
  payload_len?: number | null;
  payload?: string | null;
}

export interface DDoSTrafficCapture {
  start_time: string;
  end_time: string;
  total_logs: number;
  logs: DDoSTrafficLog[];
}

// ── Cloud Alerts ────────────────────────────────────────────────────────────

/**
 * Kind of resource an alert watches. The API decides what is valid (see `cloudAlerts.catalog()`), so
 * any string is accepted: the values listed are the ones known when this version was released.
 */
export type CloudAlertTargetType =
  | 'vps'
  | 'baremetal'
  | 'availability_group'
  | 'object_storage_bucket'
  | 'organization'
  | 'managed_database'
  | 'kubernetes_cluster'
  | 'load_balancer'
  | 'nat_gateway'
  | 'cdn_zone'
  // `string & {}` keeps the literals above in editor autocompletion while accepting any other string.
  // eslint-disable-next-line @typescript-eslint/ban-types
  | (string & {});
/** Signal of the target: a `key` of `cloudAlerts.catalog()` for its target type (for example `cpu`). */
export type CloudAlertMetric = string;
/** `threshold` is a limit the customer chose; `state` is a resource in a bad state, with no limit to choose. */
export type CloudAlertRuleKind = 'threshold' | 'state';
export type CloudAlertOperator = 'gt' | 'lt' | 'gte' | 'lte' | 'eq';
export type CloudAlertStatus = 'enabled' | 'disabled' | 'triggered' | 'resolved';

export interface CloudAlertActionRequest {
  /** Alerts can only send notifications. */
  action_type: 'notify';
  notificator_id: string;
  order?: number;
  enabled?: boolean;
}

export interface CloudAlertAction {
  id: string;
  action_type: string;
  notificator_id: string | null;
  config: Record<string, unknown> | null;
  order: number;
  enabled: boolean;
  created_at: string;
}

export interface CloudAlertSummary {
  id: string;
  project_id: number;
  name: string;
  description: string | null;
  target_type: CloudAlertTargetType;
  /** VPS id, or the uuid of the other resources: the catalog says which id each target takes. */
  target_id: string;
  /** Name of the watched resource, when it has one. */
  target_name?: string | null;
  metric_type: CloudAlertMetric;
  rule_kind?: CloudAlertRuleKind;
  /** A state alert reads `eq`. */
  operator: CloudAlertOperator;
  /** A state alert reads 1. */
  threshold: number;
  status: CloudAlertStatus;
  actions_count?: number;
  created_at: string;
}

export interface CloudAlert extends Omit<CloudAlertSummary, 'actions_count'> {
  duration_seconds: number;
  cooldown_seconds: number;
  last_triggered_at: string | null;
  last_resolved_at: string | null;
  updated_at: string;
  actions: CloudAlertAction[];
}

export interface ListCloudAlertsParams {
  project_id?: number;
  status?: CloudAlertStatus;
}

export interface CreateCloudAlertRequest {
  project_id: number;
  name: string;
  description?: string;
  target_type: CloudAlertTargetType;
  target_id: string;
  metric_type: CloudAlertMetric;
  /** Required for a threshold signal; leave it out for a state signal. */
  operator?: CloudAlertOperator;
  /** Required for a threshold signal, within the range of the signal in the catalog; leave it out for a state signal. */
  threshold?: number;
  /** How long the condition must hold, 60-3600 s (default 300). */
  duration_seconds?: number;
  /** Minimum time between two notifications, 60-86400 s (default 600). */
  cooldown_seconds?: number;
  /** 1 to 10 actions. */
  actions: CloudAlertActionRequest[];
}

/** Every field is optional; `actions` replaces all the actions. */
export interface UpdateCloudAlertRequest extends Partial<Omit<CreateCloudAlertRequest, 'project_id'>> {
  /** Use enabled / disabled to pause or resume the alert. */
  status?: CloudAlertStatus;
}

/** What can be watched: `GET /triggers/catalog`. */
export interface CloudAlertCatalog {
  version: number;
  targets: CloudAlertCatalogTarget[];
  /** Lowest and highest value of duration_seconds, cooldown_seconds and renotify_seconds. */
  limits: Record<string, [number, number]>;
}

export interface CloudAlertCatalogTarget {
  /** Value of `target_type`. */
  type: string;
  /** Which id `target_id` takes, for example `vps_id` or `kubernetes_cluster_uuid`. */
  id_kind: string;
  signals: CloudAlertCatalogSignal[];
}

export interface CloudAlertCatalogSignal {
  /** Value of `metric_type`. */
  key: string;
  kind: CloudAlertRuleKind;
  unit: string;
  /** Lowest and highest threshold accepted. */
  range: [number, number];
  range_min_exclusive: boolean;
  operators: CloudAlertOperator[];
  /** Values a form starts with; `threshold` is null when the customer has to choose one. */
  defaults: {
    operator: CloudAlertOperator;
    threshold: number | null;
    duration_seconds: number;
    cooldown_seconds: number;
    severity: string;
  };
  hysteresis: number;
  monthly: boolean;
  suggested: boolean;
  suggest_order: number | null;
  /** Only on a state signal: the condition it always has. */
  fixed?: { operator: CloudAlertOperator; threshold: number };
  /** Only on a managed database signal that does not apply to every engine. */
  engines?: string[];
}

export interface CloudAlertHistoryEvent {
  id: string;
  trigger_id: string;
  event_type: string;
  metric_value: number | null;
  details: Record<string, unknown> | null;
  created_at: string;
}

/**
 * Type of a notification channel. The list grows with the API, so any other text is accepted:
 * `client.cloudAlerts.notificators.types()` returns the ones the API knows.
 */
export type NotificatorType =
  | 'email'
  | 'slack'
  | 'discord'
  | 'pagerduty'
  | 'squadcast'
  | 'signed_webhook'
  | 'teams'
  | 'telegram'
  // eslint-disable-next-line @typescript-eslint/ban-types
  | (string & {});

/** Group of a channel type, as `types()` reports it. */
// eslint-disable-next-line @typescript-eslint/ban-types
export type NotificatorGroup = 'messaging' | 'oncall' | 'generic' | (string & {});

/** Severity a channel sends. `auto` uses the severity of the alert rule. */
export type NotificatorSeverity = 'auto' | 'critical' | 'error' | 'warning' | 'info';

/** Language of the texts a channel sends. */
export type NotificatorLang = 'en' | 'es';

/** Settings of a Slack or Discord channel. */
export interface WebhookUrlConfig {
  webhook_url: string;
}

/** Settings of a PagerDuty channel. `routing_key` is the 32 character Events API v2 integration key. */
export interface PagerDutyConfig {
  routing_key: string;
  region?: 'us' | 'eu';
  severity?: NotificatorSeverity;
  lang?: NotificatorLang;
}

/** Settings of a Squadcast channel (`webhook_url` is the incoming webhook URL). */
export interface OnCallWebhookConfig {
  webhook_url: string;
  severity?: NotificatorSeverity;
  lang?: NotificatorLang;
}

/**
 * Settings of a signed webhook channel (https, port 443 or 8443). The signing secret is created by the
 * API and returned once, in `signing_secret` of the response; do not send it.
 */
export interface SignedWebhookConfig {
  webhook_url: string;
  /** Sent as `Authorization: Bearer <auth_token>`. */
  auth_token?: string;
  severity?: NotificatorSeverity;
  lang?: NotificatorLang;
}

/** Settings of a Microsoft Teams (Workflows) channel. */
export interface TeamsConfig {
  webhook_url: string;
  lang?: NotificatorLang;
}

/** Settings of a Telegram channel. */
export interface TelegramConfig {
  bot_token: string;
  chat_id: string;
  lang?: NotificatorLang;
}

/** Settings of each channel type by id. Email takes none: it notifies the address of the account. */
export interface NotificatorConfigByType {
  email: Record<string, never>;
  slack: WebhookUrlConfig;
  discord: WebhookUrlConfig;
  pagerduty: PagerDutyConfig;
  squadcast: OnCallWebhookConfig;
  signed_webhook: SignedWebhookConfig;
  teams: TeamsConfig;
  telegram: TelegramConfig;
}

/** Settings sent when creating a channel. Any other type takes a map of text settings. */
export type NotificatorConfig =
  | NotificatorConfigByType[keyof NotificatorConfigByType]
  | Record<string, string>;

export interface Notificator {
  id: string;
  name: string;
  type: NotificatorType;
  /**
   * Public settings as saved. Secret ones (webhook URLs, routing keys, bot tokens) are masked in every
   * response; send the mask back, or leave the setting out, to keep the stored value.
   */
  config: Record<string, string>;
  enabled: boolean;
  /** Only on a new `signed_webhook` channel: its signing secret, shown once. */
  signing_secret?: string | null;
  /** Advice about what was saved, for example a Teams URL outside Microsoft domains. */
  warnings?: string[];
  created_at: string;
  updated_at: string;
}

export interface CreateNotificatorRequest {
  name: string;
  type: NotificatorType;
  /** Omit for email (sent to your address). */
  config?: NotificatorConfig;
  enabled?: boolean;
}

export interface UpdateNotificatorRequest {
  name?: string;
  /** Only what you send changes: a secret you leave out, or send masked, keeps its value. */
  config?: Partial<NotificatorConfigByType[keyof NotificatorConfigByType]> | Record<string, string>;
  enabled?: boolean;
}

/** One setting of a channel type. */
export interface NotificatorTypeField {
  name: string;
  /** Stored encrypted and returned masked. */
  secret: boolean;
  required: boolean;
  kind: string;
  enum?: string[] | null;
  default?: string | null;
  min_len?: number | null;
  max_len?: number | null;
  pattern?: string | null;
  help?: Record<string, string> | null;
  /** Created by the API (the signing secret of a signed webhook). */
  generated?: boolean;
}

/** A type of notification channel and its settings, from `GET /triggers/notificators/types`. */
export interface NotificatorTypeInfo {
  id: NotificatorType;
  label: Record<string, string>;
  group: NotificatorGroup;
  fields: NotificatorTypeField[];
  /** True when a recovery closes the incident at the provider. */
  supports_resolve: boolean;
  supports_events: boolean;
  /** `steps` is 2 when the test opens and then closes an incident; `may_notify_oncall` when it can page. */
  test: { steps: number; may_notify_oncall: boolean };
}

export interface NotificatorTypes {
  version: number;
  types: NotificatorTypeInfo[];
}

/** Answer of `rotateSecret`. The new secret is shown only here; the previous one works for 24 hours. */
export interface NotificatorSecretRotation extends Notificator {
  signing_secret: string;
}

// ── Transcoder ──────────────────────────────────────────────────────────────

/** Any S3 compatible bucket. `path` is the object key (input) or the destination prefix (output). */
export interface TranscoderS3Location {
  /** Omit for AWS. */
  endpoint?: string;
  region?: string;
  bucket: string;
  path?: string;
  access_key?: string;
  /** Never returned by the API. */
  secret_key?: string;
}

export interface TranscoderJobInput {
  source: 'url' | 's3';
  url?: string;
  s3?: TranscoderS3Location;
}

/** `type` plus free-form per-format settings (codec, height, container, ladder...). */
export interface TranscoderOutputSpec {
  type: 'file' | 'hls' | 'thumbnails' | 'gif';
  [setting: string]: unknown;
}

export interface CreateTranscoderJobRequest {
  input: TranscoderJobInput;
  output: { s3: TranscoderS3Location };
  /** 1 to 20 outputs. */
  outputs: TranscoderOutputSpec[];
  /** Called when the job finishes or fails. */
  webhook_url?: string;
  /** Sending the same key again returns the original job. */
  idempotency_key?: string;
}

export interface CreateTranscoderBatchRequest {
  output: { s3: TranscoderS3Location };
  outputs: TranscoderOutputSpec[];
  /** Its s3 block is inherited by the inputs that only give a `path`. */
  input_defaults?: TranscoderJobInput;
  /** 1 to 1000 inputs: each an s3 location, a url, or a path under input_defaults.s3. */
  inputs: Array<{
    s3?: TranscoderS3Location;
    url?: string;
    path?: string;
    /** Appended verbatim to the output path. */
    out_subpath?: string;
  }>;
  webhook_url?: string;
}

export interface TranscoderBatch {
  batch_id: string;
  job_ids: string[];
  count: number;
}

export interface TranscoderJob {
  uuid: string;
  /** queued, analyzing, encoding, finalizing, completed, failed or canceled */
  status: string | null;
  input: Record<string, unknown> | null;
  output: Record<string, unknown> | null;
  spec: { outputs: TranscoderOutputSpec[] } | null;
  /** Files produced ([{ type, bucket, key }]); null until the job finishes. */
  outputs: Array<{ type: string; bucket: string; key: string }> | null;
  progress: number | null;
  total_segments: number | null;
  completed_segments: number | null;
  batch_id: string | null;
  error: string | null;
  created_at: string | null;
}

export interface ListTranscoderJobsParams {
  batch_id?: string;
  /** 1-500, default 100. */
  limit?: number;
  offset?: number;
}

/** No total count: keep paging until a page has fewer than `limit` jobs. */
export interface TranscoderJobList {
  jobs: TranscoderJob[];
  limit: number;
  offset: number;
}

export interface TranscoderJobOutputs {
  outputs: Array<{ type: string; bucket: string; key: string }> | null;
  destination: Record<string, unknown> | null;
}

// Spot instances

/** The notice of an open interruption, as shown on the server. */
export interface SpotInterruptionNotice {
  id: string;
  /** Always "delete": an interrupted spot server is deleted. */
  action: 'delete';
  notice_at: string;
  action_at: string;
  hard_stop_at: string;
}

export interface VPSSpot {
  /** null when there is no interruption notice. */
  interruption: SpotInterruptionNotice | null;
  interruption_risk: 'normal' | 'elevated';
  /** True when the server is a worker of a Kubernetes cluster: it has no countdown notice. */
  kubernetes_worker?: boolean;
}

export type SpotInterruptionState = 'notified' | 'completed' | 'completed_by_customer' | 'cancelled';

export interface SpotKubernetes {
  cluster_uuid: string;
  pool_uuid: string;
}

export interface SpotInterruption {
  id: string;
  vps_id: number;
  vps_name: string;
  plan_name: string;
  location: string;
  project_id: number | null;
  kubernetes: SpotKubernetes | null;
  action: 'delete';
  state: SpotInterruptionState;
  notice_at: string;
  action_at: string;
  hard_stop_at: string;
  completed_at: string | null;
}

export interface SpotInterruptionPage {
  interruptions: SpotInterruption[];
  /** Pass as `before` to get the next page; null on the last page. */
  next_before: string | null;
}

export interface SpotInterruptionOptions {
  state?: SpotInterruptionState;
  /** Organization-wide list only (client.spot.listInterruptions). */
  project_id?: number;
  /** Organization-wide list only (client.spot.listInterruptions). */
  vps_id?: number;
  /** ISO 8601, notice_at >= since. Organization-wide list only. */
  since?: string;
  /** 1 to 200, default 50. */
  limit?: number;
  /** ISO 8601, notice_at < before. */
  before?: string;
}

export interface SpotCapacityOptions {
  location?: string;
  plan_name?: string;
}

export type SpotInterruptionBand = '<5%' | '5-10%' | '10-15%' | '15-20%' | '>20%';

export interface SpotCapacityPlan {
  plan_name: string;
  location: string;
  available: boolean;
  interruptions_30d: number;
  instance_months_30d: number;
  interruption_rate_30d: number;
  interruption_band: SpotInterruptionBand;
}

export interface SpotCapacity {
  generated_at: string;
  window_days: number;
  plans: SpotCapacityPlan[];
}

export type SpotEventType =
  | 'vps.spot.interruption_notice'
  | 'vps.spot.interrupted'
  | 'vps.spot.interruption_risk'
  | 'vps.spot.interruption_cancelled';

export interface SpotEventRule {
  uuid: string;
  name: string;
  destination_uuid: string;
  destination_name: string;
  events: SpotEventType[];
  project_id: number | null;
  enabled: boolean;
  created_at: string;
  updated_at: string | null;
}

export interface CreateSpotEventRuleRequest {
  name: string;
  destination_uuid: string;
  /** At least one, no repeats. */
  events: SpotEventType[];
  project_id?: number | null;
  enabled?: boolean;
}

/** The destination and the project of a rule cannot change: delete it and create another. */
export interface UpdateSpotEventRuleRequest {
  name?: string;
  events?: SpotEventType[];
  enabled?: boolean;
}

/** The common part of the JSON body of a spot webhook delivery. */
export interface SpotEventData {
  vps_id: number;
  vps_name: string;
  project_id: number | null;
  plan_name: string;
  location: string;
  kubernetes: SpotKubernetes | null;
}

export interface SpotEventInterruption {
  id: string;
  action: 'delete';
  state: SpotInterruptionState;
  notice_at: string;
  action_at: string;
  hard_stop_at: string;
  completed_at: string | null;
}

/** The interruption of a `vps.spot.interruption_notice` event: still open, never completed. */
export type SpotNoticeInterruption = Omit<SpotEventInterruption, 'state' | 'completed_at'> & {
  state: 'notified';
  completed_at: null;
};

/** The interruption of a `vps.spot.interrupted` event: closed by the platform or by the customer. */
export type SpotInterruptedInterruption = Omit<SpotEventInterruption, 'state' | 'completed_at'> & {
  state: 'completed' | 'completed_by_customer';
  completed_at: string;
};

/** The interruption of a `vps.spot.interruption_cancelled` event. */
export type SpotCancelledInterruption = Omit<SpotEventInterruption, 'state'> & {
  state: 'cancelled';
};

interface SpotEventBase<T extends SpotEventType, D> {
  id: string;
  type: T;
  created_at: string;
  data: SpotEventData & D;
  /** Added to every delivery; absent in a stored payload. attempt starts at 1 and grows on each retry. */
  delivery?: { id: string; attempt: number };
}

/**
 * The JSON body of a spot webhook delivery, discriminated by `type`. Verify the signature
 * with verifyStorageEventSignature (same scheme as the Object Storage events) before parsing it.
 */
export type SpotEvent =
  | SpotEventBase<'vps.spot.interruption_notice', { interruption: SpotNoticeInterruption }>
  | SpotEventBase<'vps.spot.interrupted', { interruption: SpotInterruptedInterruption }>
  | SpotEventBase<'vps.spot.interruption_cancelled', { interruption: SpotCancelledInterruption }>
  | SpotEventBase<'vps.spot.interruption_risk', { risk: { level: 'elevated'; since: string } }>;

// ── Account ────────────────────────────────────────────────────

export interface ProjectAccessProject {
  id: number;
  name: string;
  /** Level of a project collaborator in this project (viewer, editor, admin); null otherwise. */
  role: 'viewer' | 'editor' | 'admin' | null;
}

/** `project_access` of `GET /account/me`: the projects the credential reaches. */
export interface ProjectAccess {
  /** `all` (every project of the organization) or `selected` (only `projects`). */
  mode: 'all' | 'selected';
  projects: ProjectAccessProject[];
  /** True when the token itself is limited to projects. */
  token_limited?: boolean;
  /** Set for a project collaborator only: whether it may create resources that cost money. */
  may_spend?: boolean;
}

/** The part of `GET /account/me` the SDK types. */
export interface AccountMe {
  id: number;
  username: string;
  email: string;
  role: string | null;
  active_organization_id: number | null;
  project_access?: ProjectAccess;
}
