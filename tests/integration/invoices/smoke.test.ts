import { DataFactory } from '@DataFactory';
import { expect, test } from '@TestFixture';

test.describe('SQ-9121: Invoice creation API smoke', { tag: ['@critical'] }, () => {
  test('SQ-9121: should create a client and an invoice and read the invoice back', async ({ api }) => {
    let clientId: string | undefined;
    let invoiceId: string | undefined;

    try {
      const [, client] = await api.clients.createClientSuccessfully(DataFactory.createClient());
      clientId = client.id;

      const payload = DataFactory.createInvoice({ clientId });
      const [, created] = await api.invoices.createInvoiceSuccessfully(payload);
      invoiceId = created.id;

      const [response, invoice] = await api.invoices.getInvoiceSuccessfully(invoiceId);

      expect(response.status()).toBe(200);
      expect(invoice.client.id).toBe(clientId);
      expect(invoice.items).toHaveLength(payload.items?.length ?? 0);
    }
    finally {
      if (invoiceId) {
        await api.invoices.deleteInvoice(invoiceId);
      }
      if (clientId) {
        await api.clients.deleteClient(clientId);
      }
    }
  });
});
