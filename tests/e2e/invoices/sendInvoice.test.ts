import { DataFactory } from '@DataFactory';
import { InvoicesSteps } from '@steps/InvoicesSteps';
import { expect, test } from '@TestFixture';

const steps = new InvoicesSteps();

// Declared up front, so a test that fails before its ATC starts, or that has no ATC of its own, still reports to the TC.
function atcDetails(testId: string) {
  return { annotation: { type: 'atc', description: testId } };
}

test.describe('SQ-42: Validate send invoice from the detail page', () => {
  test.afterEach(async ({ test: { api } }) => {
    await steps.removeCreatedData(api);
  });

  test('SQ-281: should show the provider error and keep the draft when the send is rejected', atcDetails('SQ-281'), async ({ test: { api, ui } }) => {
    const { invoice, email } = await steps.createDraftToSend(api, { email: DataFactory.createClient().email, itemCount: 1 });
    await ui.invoiceDetail.goto(invoice.id);
    await ui.invoiceDetail.expectStatus('draft');

    const { status, responseBody } = await ui.invoiceDetail.confirmSend({
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoice_number,
      recipientEmail: email,
    });

    expect(status).toBe(500);
    expect(responseBody?.code).toBe('EMAIL_SEND_FAILED');
    expect(responseBody?.error).toBeTruthy();
    await ui.invoiceDetail.expectToast('error', responseBody?.error as string);
    await ui.invoiceDetail.expectStatus('draft');

    await ui.invoiceDetail.goto(invoice.id);
    await ui.invoiceDetail.expectStatus('draft');

    const state = await api.invoices.getSendState(invoice.id);
    expect(state.invoice).toMatchObject({ status: 'draft', sent_at: null });
    expect(state.emailLogs.map(log => [log.status, log.error_message])).toEqual([['failed', responseBody?.error]]);
    expect(state.events.filter(event => event.event_type === 'sent')).toHaveLength(0);
  });

  test('SQ-258: should mark the invoice sent when the user confirms the send', atcDetails('SQ-258'), async ({ test: { api, ui } }) => {
    const { invoice, email } = await steps.createDraftToSend(api);
    await ui.invoices.gotoFilteredBy(invoice.invoice_number);
    await ui.invoices.expectStatus(invoice.id, 'draft');
    await ui.invoiceDetail.goto(invoice.id);
    await ui.invoiceDetail.expectStatus('draft');

    const { status, responseBody } = await ui.invoiceDetail.confirmSend({
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoice_number,
      recipientEmail: email,
    });

    expect(status).toBe(200);
    expect(responseBody?.data?.status).toBe('sent');
    expect(responseBody?.data?.sent_at).toBeTruthy();
    expect(responseBody?.data?.email_message_id).toBeTruthy();
    await ui.invoiceDetail.expectToast('success', 'Factura enviada correctamente');
    await ui.invoiceDetail.expectSendDialogClosed();
    await ui.invoiceDetail.expectStatus('sent');

    await ui.invoiceDetail.goto(invoice.id);
    await ui.invoiceDetail.expectStatus('sent');
    await ui.invoices.gotoFilteredBy(invoice.invoice_number);
    await ui.invoices.expectStatus(invoice.id, 'sent');

    const state = await api.invoices.getSendState(invoice.id);
    expect(state.invoice.status).toBe('sent');
    expect(Date.parse(state.invoice.sent_at ?? '')).toBe(Date.parse(responseBody?.data?.sent_at ?? ''));
    expect(state.emailLogs).toHaveLength(1);
    expect(state.emailLogs[0]).toMatchObject({
      status: 'sent',
      recipient_email: email,
      resend_message_id: responseBody?.data?.email_message_id,
      attachment_name: `Invoice-${invoice.invoice_number}.pdf`,
    });
    expect(state.emailLogs[0].attachment_size_bytes).toBeGreaterThan(0);
    expect(state.events.filter(event => event.event_type === 'sent')).toHaveLength(1);
  });
});

test.describe('SQ-459: Validate send invoice from the list', () => {
  test.afterEach(async ({ test: { api } }) => {
    await steps.removeCreatedData(api);
  });

  test('SQ-459: should show the error toast and keep the dialog open when the send from the list is rejected', atcDetails('SQ-459'), async ({ test: { api, ui } }) => {
    const { invoice, email } = await steps.createDraftToSend(api, { email: DataFactory.createClient().email, itemCount: 1 });
    await ui.invoices.gotoFilteredBy(invoice.invoice_number);
    await ui.invoices.expectStatus(invoice.id, 'draft');

    const { responseBody } = await ui.invoices.sendInvoiceFromList({
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoice_number,
      recipientEmail: email,
      outcome: 'rejected',
    });

    const state = await api.invoices.getSendState(invoice.id);
    expect(state.invoice).toMatchObject({ status: 'draft', sent_at: null });
    expect(state.emailLogs.map(log => [log.status, log.error_message])).toEqual([['failed', responseBody?.error]]);
  });

  test('SQ-459: should show the success toast and close the dialog when the send from the list is accepted', atcDetails('SQ-459'), async ({ test: { api, ui } }) => {
    const { invoice, email } = await steps.createDraftToSend(api, { itemCount: 1 });
    await ui.invoices.gotoFilteredBy(invoice.invoice_number);
    await ui.invoices.expectStatus(invoice.id, 'draft');

    await ui.invoices.sendInvoiceFromList({
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoice_number,
      recipientEmail: email,
      outcome: 'accepted',
    });

    const state = await api.invoices.getSendState(invoice.id);
    expect(state.invoice.status).toBe('sent');
    expect(state.emailLogs.map(log => [log.status, log.recipient_email])).toEqual([['sent', email]]);
  });
});
