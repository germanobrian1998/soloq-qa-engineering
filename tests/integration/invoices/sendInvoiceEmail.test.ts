import type { ApiFixture } from '@TestFixture';

import { randomUUID } from 'node:crypto';

import { DataFactory } from '@DataFactory';
import { InvoicesSteps } from '@steps/InvoicesSteps';
import { config, expect, test } from '@TestFixture';

// SQ-278 types user B's password, and a trace would carry it into the published report.
test.use({ trace: 'off' });

const steps = new InvoicesSteps();

// Declared up front on the TCs that run in several tests: @atc annotates only when it starts, so a setup failure would go unreported.
function atcDetails(testId: string) {
  return { annotation: { type: 'atc', description: testId } };
}

async function payInFull(api: ApiFixture, invoiceId: string): Promise<void> {
  const [, stored] = await api.invoices.getInvoiceSuccessfully(invoiceId);
  const [payment] = await api.invoices.recordPayment({ invoiceId, amount: Number(stored.total) });
  expect(payment.status()).toBe(201);
}

test.describe('SQ-42: Validate send invoice by email', () => {
  let ownerToken: string;

  test.beforeEach(({ api }) => {
    expect(api.authToken).toBeTruthy();
    ownerToken = api.authToken as string;
  });

  test.afterEach(async ({ api }) => {
    api.setAuthToken(ownerToken);
    await steps.removeCreatedData(api);
  });

  test('SQ-279: should return 401 and send nothing when there is no session', { tag: ['@critical'] }, async ({ api }) => {
    const { invoice } = await steps.createDraftToSend(api);

    try {
      api.clearAuthToken();
      await api.invoices.rejectSendWithoutSession({ invoiceId: invoice.id, ownerToken });
    }
    finally {
      api.setAuthToken(ownerToken);
    }
  });

  for (const [label, invoiceId] of [['malformed', () => 'not-a-uuid'], ['non-existent', randomUUID]] as const) {
    test(`SQ-277: should return 404 and send nothing when the invoice id is ${label}`, atcDetails('SQ-277'), async ({ api }) => {
      await api.invoices.rejectSendForUnavailableInvoice(invoiceId());
    });
  }

  test('SQ-277: should return 404 and send nothing when the invoice id is soft-deleted', atcDetails('SQ-277'), async ({ api }) => {
    const { invoice } = await steps.createDraftToSend(api);
    expect(await api.invoices.softDeleteInvoiceRecord(invoice.id)).toBe(1);

    await api.invoices.rejectSendForUnavailableInvoice(invoice.id);
  });

  test('SQ-278: should return 404 and send nothing when the draft belongs to another user', async ({ api }) => {
    const { invoice } = await steps.createDraftToSend(api);
    const otherUser = config.testUserB;
    expect(otherUser.email).not.toBe(config.testUser.email);

    try {
      const [, tokens] = await api.auth.authenticateSuccessfully(otherUser);
      api.setAuthToken(tokens.access_token);

      await api.invoices.rejectSendForForeignInvoice({ invoiceId: invoice.id, ownerToken });
    }
    finally {
      api.setAuthToken(ownerToken);
    }
  });

  test('SQ-272: should return 400 and send nothing when the client was soft-deleted', async ({ api }) => {
    const { client, invoice } = await steps.createDraftToSend(api, { itemCount: 1 });
    const [deletion] = await api.clients.deleteClient(client.id);
    expect(deletion.status()).toBe(200);

    await api.invoices.rejectSendForDeletedClient(invoice.id);
  });

  test('SQ-281: should keep the draft when the provider rejects the send', atcDetails('SQ-281'), async ({ api }) => {
    const { invoice } = await steps.createDraftToSend(api, { email: DataFactory.createClient().email, itemCount: 1 });

    await api.invoices.failSendWhenProviderRejects(invoice.id);
  });

  for (const itemCount of [1, 2]) {
    test(`SQ-258: should send the invoice when the draft has ${itemCount} item(s)`, { tag: ['@critical'], ...atcDetails('SQ-258') }, async ({ api }) => {
      const { invoice, email } = await steps.createDraftToSend(api, { itemCount });

      await api.invoices.sendInvoiceSuccessfully({
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoice_number,
        recipientEmail: email,
      });

      const [, stored] = await api.invoices.getInvoiceSuccessfully(invoice.id);
      expect(stored.status).toBe('sent');
    });
  }

  test('SQ-282: should send on retry when the client email is fixed', async ({ api }) => {
    const { client, clientPayload, invoice } = await steps.createDraftToSend(api, {
      email: DataFactory.createClient().email,
      itemCount: 1,
    });
    await api.invoices.failSendWhenProviderRejects(invoice.id);

    const recipientEmail = steps.deliverableEmail();
    const [update] = await api.clients.updateClient({
      id: client.id,
      payload: { ...clientPayload, email: recipientEmail },
    });
    expect(update.status()).toBe(200);

    await api.invoices.resendInvoiceAfterFailureSuccessfully({ invoiceId: invoice.id, recipientEmail });
  });

  for (const status of ['sent', 'paid'] as const) {
    test(`SQ-269: should return 400 and send nothing when the invoice is ${status}`, atcDetails('SQ-269'), async ({ api }) => {
      const { invoice } = await steps.createDraftToSend(api);
      const [sending] = await api.invoices.postSend(invoice.id);
      expect(sending.status()).toBe(200);

      if (status === 'paid') {
        await payInFull(api, invoice.id);
      }

      await api.invoices.rejectSendForNonDraftInvoice({ invoiceId: invoice.id, status });
    });
  }

  test('SQ-268: should send exactly one email when two send requests race', async ({ api }) => {
    const { invoice } = await steps.createDraftToSend(api);

    await api.invoices.sendInvoiceConcurrently(invoice.id);
  });
});
