import { InvoicesSteps } from '@steps/InvoicesSteps';
import { ApiFixture, config, expect, test } from '@TestFixture';

// SQ-490 types user B's password, and a trace would carry it into the published report.
test.use({ trace: 'off' });

const numericTotals = {
  totalInvoiced: expect.any(Number),
  totalPaid: expect.any(Number),
  totalPending: expect.any(Number),
  totalOverdue: expect.any(Number),
};

// Declared up front so a setup failure is still reported under the TC: @atc annotates only when it starts.
function atcDetails(testId: string) {
  return { annotation: { type: 'atc', description: testId } };
}

test.describe('SQ-246: Validate access to the invoice history of a client', () => {
  test.afterEach(async ({ api }) => {
    await new InvoicesSteps().removeCreatedData(api);
  });

  test('SQ-490: should return 404 without invoices or totals when the client belongs to another user', atcDetails('SQ-490'), async ({ api }) => {
    // Compared as a boolean: a failed assertion would print the address into the public report.
    expect(config.testUserB.email !== config.testUser.email, 'user A and user B are different accounts').toBe(true);
    const [, client] = await api.clients.createClientSuccessfully(api.data.createClient());
    const [, draft] = await api.invoices.createInvoiceSuccessfully(api.data.createInvoice({ clientId: client.id }));

    const [ownerResponse, ownerView] = await api.clients.getClientInvoices(client.id);
    expect(ownerResponse.status()).toBe(200);
    expect(ownerView.data?.map(invoice => invoice.id)).toEqual([draft.id]);
    expect(ownerView.summary).toEqual(numericTotals);

    const otherApi = new ApiFixture({ request: api.request });
    const [, session] = await otherApi.auth.authenticateSuccessfully(config.testUserB);
    otherApi.setAuthToken(session.access_token);

    await otherApi.clients.rejectHistoryOfForeignClient(client.id);
  });

  test('SQ-491: should return 401 without invoices or totals when there is no session', atcDetails('SQ-491'), async ({ api }) => {
    const [, client] = await api.clients.createClientSuccessfully(api.data.createClient());

    const [ownerResponse, ownerView] = await api.clients.getClientInvoices(client.id);
    expect(ownerResponse.status()).toBe(200);
    expect(ownerView.summary).toEqual(numericTotals);

    const anonymousApi = new ApiFixture({ request: api.request });
    await anonymousApi.clients.rejectHistoryWithoutSession(client.id);
  });
});
