import type { SendInvoiceBody } from '@schemas/invoices.types';
import type { TestContextOptions } from '@TestContext';
import type { InterceptedData } from '@ui/UiBase';

import { expect } from '@playwright/test';
import { UiBase } from '@ui/UiBase';
import { step } from '@utils/decorators';

export interface ConfirmSendArgs {
  invoiceId: string
  invoiceNumber: string
  recipientEmail: string
}

export class InvoiceDetailPage extends UiBase {
  constructor(options: TestContextOptions) {
    super(options);
  }

  private readonly sendButton = () => this.page.getByTestId('send-invoice-button');
  private readonly sendDialog = () => this.page.getByTestId('send-invoice-dialog');

  @step
  async goto(invoiceId: string): Promise<void> {
    await this.page.goto(this.buildUrl(`/invoices/${invoiceId}`));
    await expect(this.page.getByTestId('invoice-detail-page')).toBeVisible();
  }

  @step
  async confirmSend(
    { invoiceId, invoiceNumber, recipientEmail }: ConfirmSendArgs,
  ): Promise<InterceptedData<unknown, SendInvoiceBody>> {
    await this.sendButton().click();
    await expect(this.sendDialog()).toContainText(invoiceNumber);
    await expect(this.sendDialog()).toContainText(recipientEmail);

    return this.interceptResponse<unknown, SendInvoiceBody>({
      urlPattern: `/api/invoices/${invoiceId}/send`,
      action: async () => this.page.getByTestId('confirm-send-button').click(),
    });
  }

  @step
  async expectToast(type: 'success' | 'error', message: string): Promise<void> {
    await expect(this.page.locator(`[data-sonner-toast][data-type="${type}"]`).filter({ hasText: message })).toBeVisible();
  }

  @step
  async expectSendDialogClosed(): Promise<void> {
    await expect(this.sendDialog()).toBeHidden();
  }

  @step
  async expectStatus(status: 'draft' | 'sent'): Promise<void> {
    await expect(this.page.getByTestId(`invoice-status-badge-${status}`)).toBeVisible();
    await expect(this.sendButton()).toBeVisible({ visible: status === 'draft' });
  }
}
