import type { TestContextOptions } from '@TestContext';

import { LoginPage } from '@ui/LoginPage';
import { UiBase } from '@ui/UiBase';

export class UiFixture extends UiBase {
  readonly login: LoginPage;

  constructor(options: TestContextOptions) {
    super(options);

    this.login = new LoginPage(options);
  }
}
