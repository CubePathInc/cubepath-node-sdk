import { HttpClient } from '../client';
import {
  DetailResponse,
  ManagedDatabase,
  ManagedDatabaseSummary,
  ManagedDatabaseLocationPlans,
  ManagedDatabaseEngine,
  ManagedDatabaseEngineInfo,
  ManagedDatabaseBackupResponse,
  RestoreManagedDatabaseRequest,
  ManagedDatabaseTopic,
  CreateManagedDatabaseTopicRequest,
  UpdateManagedDatabaseTopicRequest,
  ManagedDatabaseTopicChange,
  ManagedDatabaseACL,
  CreateManagedDatabaseACLRequest,
  ManagedDatabaseACLCreated,
  UpdateManagedDatabaseUserRequest,
  UpdateManagedDatabaseUserResponse,
  CreateManagedDatabaseRequest,
  CreateManagedDatabaseResponse,
  UpdateManagedDatabaseRequest,
  ScaleManagedDatabaseRequest,
  ScaleManagedDatabaseResponse,
  ManagedDatabaseCredentials,
  ManagedDatabaseConfig,
  UpdateManagedDatabaseConfigResponse,
  ManagedDatabaseMetrics,
  ManagedDatabaseMetricsParams,
  ManagedDatabaseLogicalDatabase,
  CreateLogicalDatabaseResponse,
  ManagedDatabaseUser,
  CreateManagedDatabaseUserRequest,
  CreateManagedDatabaseUserResponse,
} from '../types';

/** Logical databases inside a MySQL, PostgreSQL or ClickHouse instance (Valkey and Kafka have none). */
export class ManagedDatabaseDatabasesService {
  constructor(private readonly http: HttpClient) {}

  async list(mdUUID: string): Promise<ManagedDatabaseLogicalDatabase[]> {
    return this.http.get<ManagedDatabaseLogicalDatabase[]>(`/managed-databases/${mdUUID}/databases`);
  }

  /** Created asynchronously: usable once its status is "active". */
  async create(mdUUID: string, name: string): Promise<CreateLogicalDatabaseResponse> {
    return this.http.post<CreateLogicalDatabaseResponse>(`/managed-databases/${mdUUID}/databases`, { name });
  }

  /** Drops the database and its data. */
  async delete(mdUUID: string, dbUUID: string): Promise<DetailResponse> {
    return this.http.delete<DetailResponse>(`/managed-databases/${mdUUID}/databases/${dbUUID}`);
  }
}

export class ManagedDatabaseUsersService {
  constructor(private readonly http: HttpClient) {}

  async list(mdUUID: string): Promise<ManagedDatabaseUser[]> {
    return this.http.get<ManagedDatabaseUser[]>(`/managed-databases/${mdUUID}/users`);
  }

  /** The password (yours, or a generated one) is only returned by this call. */
  async create(mdUUID: string, req: CreateManagedDatabaseUserRequest): Promise<CreateManagedDatabaseUserResponse> {
    return this.http.post<CreateManagedDatabaseUserResponse>(`/managed-databases/${mdUUID}/users`, req);
  }

  /** Changes the access level and the logical databases of a user (ClickHouse), applied in the background. */
  async update(
    mdUUID: string,
    userUUID: string,
    req: UpdateManagedDatabaseUserRequest,
  ): Promise<UpdateManagedDatabaseUserResponse> {
    return this.http.patch<UpdateManagedDatabaseUserResponse>(`/managed-databases/${mdUUID}/users/${userUUID}`, req);
  }

  async delete(mdUUID: string, userUUID: string): Promise<DetailResponse> {
    return this.http.delete<DetailResponse>(`/managed-databases/${mdUUID}/users/${userUUID}`);
  }
}

/** Apache Kafka topics. Every change is applied in the background: follow status. */
export class ManagedDatabaseTopicsService {
  constructor(private readonly http: HttpClient) {}

  async list(mdUUID: string): Promise<ManagedDatabaseTopic[]> {
    return this.http.get<ManagedDatabaseTopic[]>(`/managed-databases/${mdUUID}/topics`);
  }

  async create(mdUUID: string, req: CreateManagedDatabaseTopicRequest): Promise<ManagedDatabaseTopicChange> {
    return this.http.post<ManagedDatabaseTopicChange>(`/managed-databases/${mdUUID}/topics`, req);
  }

  /** Partitions can only grow; a null retention or max message size puts the default back. */
  async update(
    mdUUID: string,
    topicUUID: string,
    req: UpdateManagedDatabaseTopicRequest,
  ): Promise<ManagedDatabaseTopicChange> {
    return this.http.patch<ManagedDatabaseTopicChange>(`/managed-databases/${mdUUID}/topics/${topicUUID}`, req);
  }

  /** Deletes the topic and its data. */
  async delete(mdUUID: string, topicUUID: string): Promise<ManagedDatabaseTopicChange> {
    return this.http.delete<ManagedDatabaseTopicChange>(`/managed-databases/${mdUUID}/topics/${topicUUID}`);
  }
}

/** Apache Kafka ACL rules: what each user can do on which topics and consumer groups. A new user has access to nothing until it gets a rule. */
export class ManagedDatabaseACLsService {
  constructor(private readonly http: HttpClient) {}

  async list(mdUUID: string): Promise<ManagedDatabaseACL[]> {
    return this.http.get<ManagedDatabaseACL[]>(`/managed-databases/${mdUUID}/acls`);
  }

  async create(mdUUID: string, req: CreateManagedDatabaseACLRequest): Promise<ManagedDatabaseACLCreated> {
    return this.http.post<ManagedDatabaseACLCreated>(`/managed-databases/${mdUUID}/acls`, req);
  }

  async delete(mdUUID: string, aclUUID: string): Promise<DetailResponse> {
    return this.http.delete<DetailResponse>(`/managed-databases/${mdUUID}/acls/${aclUUID}`);
  }
}

export class ManagedDatabasesService {
  public readonly databases: ManagedDatabaseDatabasesService;
  public readonly users: ManagedDatabaseUsersService;
  public readonly topics: ManagedDatabaseTopicsService;
  public readonly acls: ManagedDatabaseACLsService;

  constructor(private readonly http: HttpClient) {
    this.databases = new ManagedDatabaseDatabasesService(http);
    this.users = new ManagedDatabaseUsersService(http);
    this.topics = new ManagedDatabaseTopicsService(http);
    this.acls = new ManagedDatabaseACLsService(http);
  }

  /** The engines the platform offers with their versions, node counts, endpoints, features and parameters. */
  async listEngines(): Promise<ManagedDatabaseEngineInfo[]> {
    return this.http.get<ManagedDatabaseEngineInfo[]>('/managed-databases/engines');
  }

  /** Plans grouped by location. Prices are per node per hour. */
  async listPlans(engine?: ManagedDatabaseEngine): Promise<ManagedDatabaseLocationPlans[]> {
    const query = engine ? { engine } : undefined;
    return this.http.get<ManagedDatabaseLocationPlans[]>('/managed-database-plans/', query);
  }

  async list(): Promise<ManagedDatabaseSummary[]> {
    return this.http.get<ManagedDatabaseSummary[]>('/managed-databases/');
  }

  async get(mdUUID: string): Promise<ManagedDatabase> {
    return this.http.get<ManagedDatabase>(`/managed-databases/${mdUUID}`);
  }

  /** Provisioned asynchronously: usable once its status is "active". */
  async create(req: CreateManagedDatabaseRequest): Promise<CreateManagedDatabaseResponse> {
    return this.http.post<CreateManagedDatabaseResponse>('/managed-databases/', req);
  }

  /** Change the name, label, backup policy or allowed networks. */
  async update(mdUUID: string, req: UpdateManagedDatabaseRequest): Promise<DetailResponse> {
    return this.http.patch<DetailResponse>(`/managed-databases/${mdUUID}`, req);
  }

  /** Deletes the database and all its data, asynchronously. */
  async delete(mdUUID: string): Promise<DetailResponse> {
    return this.http.delete<DetailResponse>(`/managed-databases/${mdUUID}`);
  }

  async setProtection(mdUUID: string, enabled: boolean): Promise<DetailResponse> {
    return this.http.post<DetailResponse>(`/managed-databases/${mdUUID}/protection`, { enabled });
  }

  /** Starts a full backup now, in addition to the daily one. The database stays available while it runs. */
  async backup(mdUUID: string): Promise<ManagedDatabaseBackupResponse> {
    return this.http.post<ManagedDatabaseBackupResponse>(`/managed-databases/${mdUUID}/backups`);
  }

  /**
   * Creates a new database from the backups of an existing one; the original is never touched. Provisioning
   * continues in the background: poll get until the new database is "active".
   */
  async restore(mdUUID: string, req: RestoreManagedDatabaseRequest): Promise<CreateManagedDatabaseResponse> {
    return this.http.post<CreateManagedDatabaseResponse>(`/managed-databases/${mdUUID}/restore`, req);
  }

  /** Change the replica count or move to another plan of the same engine and location. */
  async scale(mdUUID: string, req: ScaleManagedDatabaseRequest): Promise<ScaleManagedDatabaseResponse> {
    return this.http.post<ScaleManagedDatabaseResponse>(`/managed-databases/${mdUUID}/scale`, req);
  }

  /**
   * Admin credentials and connection URI; needs a token with write access. For Kafka, schema_registry_url is the
   * https URL of the Schema Registry (built from its endpoint; same user and password, HTTP Basic), null otherwise.
   */
  async getCredentials(mdUUID: string): Promise<ManagedDatabaseCredentials> {
    const creds = await this.http.get<ManagedDatabaseCredentials>(`/managed-databases/${mdUUID}/credentials`);
    const registry = creds.endpoints?.find((e) => e.role === 'schema_registry');
    return { ...creds, schema_registry_url: registry ? `https://${registry.host}:${registry.port}` : null };
  }

  /** Generates a new admin password; read it with getCredentials once the database is active again. */
  async rotateCredentials(mdUUID: string): Promise<DetailResponse & { uuid: string }> {
    return this.http.post<DetailResponse & { uuid: string }>(`/managed-databases/${mdUUID}/credentials/rotate`);
  }

  /** The tunable parameters of the engine, with their type, bounds and defaults. */
  async getConfig(mdUUID: string): Promise<ManagedDatabaseConfig> {
    return this.http.get<ManagedDatabaseConfig>(`/managed-databases/${mdUUID}/config`);
  }

  async updateConfig(
    mdUUID: string,
    params: Record<string, string | number | boolean>,
  ): Promise<UpdateManagedDatabaseConfigResponse> {
    return this.http.patch<UpdateManagedDatabaseConfigResponse>(`/managed-databases/${mdUUID}/config`, { params });
  }

  async getMetrics(mdUUID: string, params?: ManagedDatabaseMetricsParams): Promise<ManagedDatabaseMetrics> {
    const query: Record<string, string> = {};
    if (params?.metrics?.length) query.metrics = params.metrics.join(',');
    if (params?.time_range) query.time_range = params.time_range;
    return this.http.get<ManagedDatabaseMetrics>(
      `/managed-databases/${mdUUID}/metrics`,
      Object.keys(query).length ? query : undefined,
    );
  }
}
