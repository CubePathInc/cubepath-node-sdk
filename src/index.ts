import { ClientOptions } from './types';
import { HttpClient } from './client';
import { AccountService } from './services/account';
import { ProjectsService } from './services/projects';
import { SSHKeysService } from './services/ssh_keys';
import { VPSService } from './services/vps';
import { BaremetalService } from './services/baremetal';
import { NetworksService } from './services/networks';
import { FloatingIPsService } from './services/floating_ips';
import { FirewallService } from './services/firewall';
import { DNSService } from './services/dns';
import { LoadBalancerService } from './services/loadbalancer';
import { CDNService } from './services/cdn';
import { KubernetesService } from './services/kubernetes';
import { PricingService } from './services/pricing';
import { DDoSService } from './services/ddos';
import { AIGatewayService } from './services/ai_gateway';
import { NATGatewayService } from './services/nat_gateway';
import { ObjectStorageService } from './services/object_storage';
import { ManagedDatabasesService } from './services/managed_databases';
import { DDoSMitigationService } from './services/ddos_mitigation';
import { CloudAlertsService } from './services/cloud_alerts';
import { TranscoderService } from './services/transcoder';
import { SpotService } from './services/spot';

export class CubePath {
  public readonly account: AccountService;
  public readonly projects: ProjectsService;
  public readonly sshKeys: SSHKeysService;
  public readonly vps: VPSService;
  public readonly baremetal: BaremetalService;
  public readonly networks: NetworksService;
  public readonly floatingIPs: FloatingIPsService;
  public readonly firewall: FirewallService;
  public readonly dns: DNSService;
  public readonly loadBalancer: LoadBalancerService;
  public readonly cdn: CDNService;
  public readonly kubernetes: KubernetesService;
  public readonly pricing: PricingService;
  public readonly ddos: DDoSService;
  public readonly aiGateway: AIGatewayService;
  public readonly natGateway: NATGatewayService;
  public readonly objectStorage: ObjectStorageService;
  public readonly managedDatabases: ManagedDatabasesService;
  public readonly ddosMitigation: DDoSMitigationService;
  public readonly cloudAlerts: CloudAlertsService;
  public readonly transcoder: TranscoderService;
  public readonly spot: SpotService;

  private readonly http: HttpClient;

  /**
   * True once an answer carried `X-CubePath-Limited: projects` (the token is limited to projects). It is false
   * before the first answer and stays true afterwards. With a limited token a not found (404) also means
   * "outside the projects of the token".
   */
  get limited(): boolean {
    return this.http.limited;
  }

  constructor(options: ClientOptions) {
    const http = new HttpClient(options);

    this.http = http;
    this.account = new AccountService(http);
    this.projects = new ProjectsService(http);
    this.sshKeys = new SSHKeysService(http);
    this.vps = new VPSService(http);
    this.baremetal = new BaremetalService(http);
    this.networks = new NetworksService(http);
    this.floatingIPs = new FloatingIPsService(http);
    this.firewall = new FirewallService(http);
    this.dns = new DNSService(http);
    this.loadBalancer = new LoadBalancerService(http);
    this.cdn = new CDNService(http);
    this.kubernetes = new KubernetesService(http);
    this.pricing = new PricingService(http);
    this.ddos = new DDoSService(http);
    this.aiGateway = new AIGatewayService(http, options);
    this.natGateway = new NATGatewayService(http);
    this.objectStorage = new ObjectStorageService(http);
    this.managedDatabases = new ManagedDatabasesService(http);
    this.ddosMitigation = new DDoSMitigationService(http);
    this.cloudAlerts = new CloudAlertsService(http);
    this.transcoder = new TranscoderService(http);
    this.spot = new SpotService(http);
  }
}

export { CubePathError } from './errors';
export { verifyStorageEventSignature, StorageEventSignatureError } from './webhooks';
export * from './types';
