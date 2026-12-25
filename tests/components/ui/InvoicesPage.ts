import type { SendInvoiceBody } from '@schemas/invoices.types';
import type { TestContextOptions } from '@TestContext';
import type { InterceptedData } from '@ui/UiBase';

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

  private readonly quickSendButton = (invoiceId: string) => this.page.getByTestId(`quick-send-${invoiceId}`);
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
    await expect(this.quickSendButton(invoiceId)).toBeVisible({ visible: status === 'draft' });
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
    }, { times: 1 });

    try {
      await this.confirmButton().click();
      await expect(this.confirmButton()).toBeDisabled();
      await expect(this.confirmButton()).toHaveText('Enviando...');
    }
    finally {
      release();
    }
  }

  // The toast hides itself after a few seconds, so it is checked before the wait for the list.
  private async confirmAndExpectToast(
    invoiceId: string,
    outcome: SendFromListArgs['outcome'],
  ): Promise<InterceptedData<unknown, SendInvoiceBody>> {
    const sent = await this.interceptResponse<unknown, SendInvoiceBody>({
      urlPattern: `/api/invoices/${invoiceId}/send`,
      action: async () => this.confirmWhileRequestIsHeld(invoiceId),
    });
    const { status, responseBody } = sent;

    if (outcome === 'accepted') {
      expect(status).toBe(200);
      await expect(this.toast('success', 'Factura enviada correctamente')).toBeVisible();
    }
    else {
      expect(status).toBe(500);
      expect(responseBody?.code).toBe('EMAIL_SEND_FAILED');
      expect(responseBody?.error).toBeTruthy();
      await expect(this.toast('error', responseBody?.error as string)).toBeVisible();
    }
    return sent;
  }

  @atc('SQ-459')
  async sendInvoiceFromList(
    { invoiceId, invoiceNumber, recipientEmail, outcome }: SendFromListArgs,
  ): Promise<InterceptedData<unknown, SendInvoiceBody>> {
    await this.quickSendButton(invoiceId).click();
    await expect(this.sendDialog()).toContainText(invoiceNumber);
    await expect(this.sendDialog()).toContainText(recipientEmail);

    // A rejected send leaves the row on draft, so the row proves nothing until the list has been read again.
    const [sent] = await Promise.all([
      this.confirmAndExpectToast(invoiceId, outcome),
      this.page.waitForResponse(response => new URL(response.url()).pathname === '/api/invoices', { timeout: 30000 }),
    ]);

    if (outcome === 'accepted') {
      await expect(this.sendDialog()).toBeHidden();
      await this.expectStatus(invoiceId, 'sent');
    }
    else {
      await expect(this.confirmButton()).toBeEnabled();
      await expect(this.sendDialog()).toBeVisible();
      await this.expectStatus(invoiceId, 'draft');
    }

    return sent;
  }
}
