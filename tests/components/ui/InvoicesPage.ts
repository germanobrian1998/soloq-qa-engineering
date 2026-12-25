import type { TestContextOptions } from '@TestContext';

import { expect } from '@playwright/test';
import { UiBase } from '@ui/UiBase';
import { step } from '@utils/decorators';

export class InvoicesPage extends UiBase {
  constructor(options: TestContextOptions) {
    super(options);
  }

  @step
  async gotoFilteredBy(invoiceNumber: string): Promise<void> {
    await this.page.goto(this.buildUrl(`/invoices?q=${encodeURIComponent(invoiceNumber)}`));
    await expect(this.page.getByTestId('invoice-list')).toBeVisible();
  }

  @step
  async expectStatus(invoiceId: string, status: 'draft' | 'sent'): Promise<void> {
    const row = this.page.getByTestId(`invoice-row-${invoiceId}`);
    await expect(row.getByTestId(`invoice-status-badge-${status}`)).toBeVisible();
    await expect(row.getByTestId(`quick-send-${invoiceId}`)).toBeVisible({ visible: status === 'draft' });
  }
}
