import { HttpClient } from '../client';
import { AccountMe } from '../types';

export class AccountService {
  constructor(private readonly http: HttpClient) {}

  /**
   * The account behind the token (`GET /account/me`, scope `account:read`). `project_access` tells which projects the
   * token reaches: for a token limited to projects it is `mode: 'selected'` with the effective projects and
   * `token_limited: true`.
   */
  async me(): Promise<AccountMe> {
    return this.http.get<AccountMe>('/account/me');
  }
}
