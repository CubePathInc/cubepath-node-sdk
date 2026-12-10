import { HttpClient } from '../client';
import {
  SpotInterruptionPage,
  SpotInterruptionOptions,
  SpotCapacity,
  SpotCapacityOptions,
  SpotEventRule,
  CreateSpotEventRuleRequest,
  UpdateSpotEventRuleRequest,
  DetailResponse,
} from '../types';

export function spotInterruptionQuery(opts?: SpotInterruptionOptions): Record<string, string> | undefined {
  if (!opts) return undefined;
  const query: Record<string, string> = {};
  if (opts.state) query.state = opts.state;
  if (opts.project_id !== undefined) query.project_id = String(opts.project_id);
  if (opts.vps_id !== undefined) query.vps_id = String(opts.vps_id);
  if (opts.since) query.since = opts.since;
  if (opts.limit !== undefined) query.limit = String(opts.limit);
  if (opts.before) query.before = opts.before;
  return Object.keys(query).length ? query : undefined;
}

/**
 * Spot instances: interruption history, platform capacity and the rules that send
 * spot events to a webhook destination. Destinations are the ones of
 * client.objectStorage (createEventDestination...); a delivery is verified with
 * verifyStorageEventSignature.
 */
export class SpotService {
  constructor(private readonly http: HttpClient) {}

  /** Interruptions of the whole organization, newest first. Page with `next_before`. */
  async listInterruptions(opts?: SpotInterruptionOptions): Promise<SpotInterruptionPage> {
    return this.http.get<SpotInterruptionPage>('/spot/interruptions', spotInterruptionQuery(opts));
  }

  /** Interruption rate of every spot plan over the last 30 days. Platform data, cached for 5 minutes. */
  async capacity(opts?: SpotCapacityOptions): Promise<SpotCapacity> {
    const query: Record<string, string> = {};
    if (opts?.location) query.location = opts.location;
    if (opts?.plan_name) query.plan_name = opts.plan_name;
    return this.http.get<SpotCapacity>('/spot/capacity', Object.keys(query).length ? query : undefined);
  }

  async listEventRules(): Promise<SpotEventRule[]> {
    return this.http.get<SpotEventRule[]>('/spot/event-rules');
  }

  async createEventRule(req: CreateSpotEventRuleRequest): Promise<SpotEventRule> {
    return this.http.post<SpotEventRule>('/spot/event-rules', req);
  }

  async updateEventRule(uuid: string, req: UpdateSpotEventRuleRequest): Promise<SpotEventRule> {
    return this.http.put<SpotEventRule>(`/spot/event-rules/${uuid}`, req);
  }

  async deleteEventRule(uuid: string): Promise<DetailResponse> {
    return this.http.delete<DetailResponse>(`/spot/event-rules/${uuid}`);
  }
}
