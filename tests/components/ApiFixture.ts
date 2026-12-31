import type { TestContextOptions } from '@TestContext';

import { ApiBase } from '@api/ApiBase';
import { AuthApi } from '@api/AuthApi';
import { ClientsApi } from '@api/ClientsApi';
import { InvoicesApi } from '@api/InvoicesApi';
import { ReminderSettingsApi } from '@api/ReminderSettingsApi';

export class ApiFixture extends ApiBase {
  readonly auth: AuthApi;

  readonly clients: ClientsApi;

  readonly invoices: InvoicesApi;

  readonly reminderSettings: ReminderSettingsApi;

  constructor(options: TestContextOptions) {
    super(options);

    this.auth = new AuthApi(options);
    this.clients = new ClientsApi(options);
    this.invoices = new InvoicesApi(options);
    this.reminderSettings = new ReminderSettingsApi(options);
  }

  override setAuthToken(token: string) {
    super.setAuthToken(token);
    this.auth.setAuthToken(token);
    this.clients.setAuthToken(token);
    this.invoices.setAuthToken(token);
    this.reminderSettings.setAuthToken(token);
  }

  override clearAuthToken() {
    super.clearAuthToken();
    this.auth.clearAuthToken();
    this.clients.clearAuthToken();
    this.invoices.clearAuthToken();
    this.reminderSettings.clearAuthToken();
  }
}
