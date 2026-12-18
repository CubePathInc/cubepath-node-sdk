import { HttpClient } from '../client';
import { baremetalTarget } from '../baremetal_ref';
import {
  CloudAlert,
  CloudAlertCatalog,
  CloudAlertSummary,
  ListCloudAlertsParams,
  CreateCloudAlertRequest,
  UpdateCloudAlertRequest,
  CloudAlertHistoryEvent,
  Notificator,
  CreateNotificatorRequest,
  UpdateNotificatorRequest,
  NotificatorTypes,
  NotificatorSecretRotation,
} from '../types';

/** Notification channels (email, Slack, Discord, PagerDuty, Squadcast, Better Stack, signed webhook, Teams, Telegram) the alerts send to. */
export class NotificatorsService {
  constructor(private readonly http: HttpClient) {}

  /** Secret settings (webhook URLs, routing keys, bot tokens) come back masked. */
  async list(): Promise<Notificator[]> {
    return this.http.get<Notificator[]>('/triggers/notificators/');
  }

  async get(notificatorId: string): Promise<Notificator> {
    return this.http.get<Notificator>(`/triggers/notificators/${notificatorId}`);
  }

  async create(req: CreateNotificatorRequest): Promise<Notificator> {
    return this.http.post<Notificator>('/triggers/notificators/', req);
  }

  async update(notificatorId: string, req: UpdateNotificatorRequest): Promise<Notificator> {
    return this.http.put<Notificator>(`/triggers/notificators/${notificatorId}`, req);
  }

  /** The channel types and the settings of each one. */
  async types(): Promise<NotificatorTypes> {
    return this.http.get<NotificatorTypes>('/triggers/notificators/types');
  }

  /** New signing secret of a `signed_webhook` channel. It is returned once; the previous one works for 24 hours. */
  async rotateSecret(notificatorId: string): Promise<NotificatorSecretRotation> {
    return this.http.post<NotificatorSecretRotation>(`/triggers/notificators/${notificatorId}/rotate-secret`);
  }

  /** Fails while an alert still uses the channel, or while a channel of an on-call tool has an open incident. */
  async delete(notificatorId: string): Promise<void> {
    await this.http.delete(`/triggers/notificators/${notificatorId}`);
  }
}

/** Alerts on a signal of a resource: a threshold the customer chose, or a resource in a bad state. */
export class CloudAlertsService {
  public readonly notificators: NotificatorsService;

  constructor(private readonly http: HttpClient) {
    this.notificators = new NotificatorsService(http);
  }

  /** What can be watched: target types, their signals, units, ranges and defaults. The same for every account. */
  async catalog(): Promise<CloudAlertCatalog> {
    return this.http.get<CloudAlertCatalog>('/triggers/catalog');
  }

  async list(params?: ListCloudAlertsParams): Promise<CloudAlertSummary[]> {
    const query: Record<string, string> = {};
    if (params?.project_id !== undefined) query.project_id = String(params.project_id);
    if (params?.status) query.status = params.status;
    return this.http.get<CloudAlertSummary[]>('/triggers/', Object.keys(query).length ? query : undefined);
  }

  async get(alertId: string): Promise<CloudAlert> {
    return this.http.get<CloudAlert>(`/triggers/${alertId}`);
  }

  async create(req: CreateCloudAlertRequest): Promise<CloudAlert> {
    const body = { ...req, target_id: baremetalTarget(req.target_type, req.target_id) };
    return this.http.post<CloudAlert>('/triggers/', body);
  }

  async update(alertId: string, req: UpdateCloudAlertRequest): Promise<CloudAlert> {
    const body = req.target_id === undefined ? req : { ...req, target_id: baremetalTarget(req.target_type, req.target_id) };
    return this.http.put<CloudAlert>(`/triggers/${alertId}`, body);
  }

  async delete(alertId: string): Promise<void> {
    await this.http.delete(`/triggers/${alertId}`);
  }

  /** Fired and recovered events, newest first (limit 1-200, default 50). */
  async history(alertId: string, limit?: number): Promise<CloudAlertHistoryEvent[]> {
    const query = limit !== undefined ? { limit: String(limit) } : undefined;
    return this.http.get<CloudAlertHistoryEvent[]>(`/triggers/${alertId}/history`, query);
  }
}
