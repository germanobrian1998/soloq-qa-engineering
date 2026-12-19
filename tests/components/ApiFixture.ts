import type { TestContextOptions } from '@TestContext';

import { ApiBase } from '@api/ApiBase';
import { AuthApi } from '@api/AuthApi';

export class ApiFixture extends ApiBase {
  readonly auth: AuthApi;

  constructor(options: TestContextOptions) {
    super(options);

    this.auth = new AuthApi(options);
  }

  override setAuthToken(token: string) {
    super.setAuthToken(token);
    this.auth.setAuthToken(token);
  }

  override clearAuthToken() {
    super.clearAuthToken();
    this.auth.clearAuthToken();
  }
}
