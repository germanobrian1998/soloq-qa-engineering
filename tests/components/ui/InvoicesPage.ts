import type { SendInvoiceBody } from '@schemas/invoices.types';
import type { TestContextOptions } from '@TestContext';

import { expect } from '@playwright/test';
import { UiBase } from '@ui/UiBase';
import { atc, step } from '@utils/decorators';

export interface SendFromListArgs {
  invoiceId: string
  invoiceNumber: string
  recipientEmail: string
  outcome: 'accepted' | 'rejected'
}

export class InvoicesPage extends UiBase {
  constructor(options: TestContextOptions) {
    super(options);
  }

  private readonly sendDialog = () => this.page.getByTestId('send-invoice-dialog');
  private readonly confirmButton = () => this.page.getByTestId('confirm-send-button');

  private readonly toast = (type: 'success' | 'error', message: string) =>
    this.page.locator(`[data-sonner-toast][data-type="${type}"]`).filter({ hasText: message });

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

  @atc('SQ-459')
  async sendFromList({ invoiceId, invoiceNumber, recipientEmail, outcome }: SendFromListArgs): Promise<SendInvoiceBody> {
    await this.page.getByTestId(`quick-send-${invoiceId}`).click();
    await expect(this.sendDialog()).toContainText(invoiceNumber);
    await expect(this.sendDialog()).toContainText(recipientEmail);

    const { status, responseBody } = await this.interceptResponse<unknown, SendInvoiceBody>({
      urlPattern: `/api/invoices/${invoiceId}/send`,
      action: async () => this.confirmWhileRequestIsHeld(invoiceId),
    });

    if (outcome === 'accepted') {
      expect(status).toBe(200);
      await expect(this.toast('success', 'Factura enviada correctamente')).toBeVisible();
      await expect(this.sendDialog()).toBeHidden();
      await this.expectStatus(invoiceId, 'sent');
    }
    else {
      expect(status).toBe(500);
      expect(responseBody?.code).toBe('EMAIL_SEND_FAILED');
      expect(responseBody?.error).toBeTruthy();
      await expect(this.toast('error', responseBody?.error as string)).toBeVisible();
      await expect(this.confirmButton()).toBeEnabled();
      // A dialog that is closing stays visible until its animation ends; data-state changes at once.
      await expect(this.sendDialog()).toHaveAttribute('data-state', 'open');
      await this.expectStatus(invoiceId, 'draft');
    }

    return responseBody as SendInvoiceBody;
  }

  // The request goes on to the real API: it is only held long enough to observe the pending state.
  private async confirmWhileRequestIsHeld(invoiceId: string): Promise<void> {
    let release = () => {};
    const released = new Promise<void>((resolve) => {
      release = resolve;
    });
    await this.page.route(`**/api/invoices/${invoiceId}/send`, async (route) => {
      await released;
      await route.continue();
    });

    try {
      await this.confirmButton().click();
      await expect(this.confirmButton()).toBeDisabled();
      await expect(this.confirmButton()).toHaveText('Enviando...');
    }
    finally {
      release();
    }
  }
}
