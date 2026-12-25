import type { TestContextOptions } from '@TestContext';

import { InvoiceDetailPage } from '@ui/InvoiceDetailPage';
import { InvoicesPage } from '@ui/InvoicesPage';
import { LoginPage } from '@ui/LoginPage';
import { UiBase } from '@ui/UiBase';

export class UiFixture extends UiBase {
  readonly login: LoginPage;
  readonly invoices: InvoicesPage;
  readonly invoiceDetail: InvoiceDetailPage;

  constructor(options: TestContextOptions) {
    super(options);

    this.login = new LoginPage(options);
    this.invoices = new InvoicesPage(options);
    this.invoiceDetail = new InvoiceDetailPage(options);
  }
}
