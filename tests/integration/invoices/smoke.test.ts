import { DataFactory } from '@DataFactory';
import { expect, test } from '@TestFixture';

test.describe('SQ-9121: Invoice creation API smoke', { tag: ['@critical'] }, () => {
  test.afterEach(async ({ api }) => {
    const failures = [...await api.invoices.cleanup(), ...await api.clients.cleanup()];
    for (const failure of failures) {
      console.warn(`Teardown: ${failure}`);
      test.info().annotations.push({ type: 'teardown-failure', description: failure });
    }
  });

  test('SQ-9121: should create a client and an invoice and read the invoice back', async ({ api }) => {
    const [, client] = await api.clients.createClientSuccessfully(DataFactory.createClient());

    const payload = DataFactory.createInvoice({ clientId: client.id });
    const [, created] = await api.invoices.createInvoiceSuccessfully(payload);

    const [, invoice] = await api.invoices.getInvoiceSuccessfully(created.id);

    expect(invoice.client.id).toBe(client.id);
    expect(invoice.items).toHaveLength(payload.items?.length ?? 0);
  });
});
