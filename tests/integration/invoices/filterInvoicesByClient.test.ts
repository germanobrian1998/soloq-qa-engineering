import type { ListForeignClientArgs } from '@api/InvoicesApi';

import { InvoicesSteps } from '@steps/InvoicesSteps';
import { ApiFixture, config, expect, test } from '@TestFixture';

// The setup types user B's password, and a trace would carry it into the published report.
test.use({ trace: 'off' });

// Declared up front because the TC runs in several tests: @atc annotates only when it starts, so a setup failure would go unreported.
const atcDetails = { annotation: { type: 'atc', description: 'SQ-447' } };

// User B owns two drafts and only one matches the search, which exposes a search that is ignored.
const foreignClientQueries: {
  label: string
  buildQuery: (prefix: string) => ListForeignClientArgs['query']
  ownTotal: number
}[] = [
  { label: 'a standard query', buildQuery: () => ({}), ownTotal: 2 },
  { label: 'a search query', buildQuery: prefix => ({ search: prefix }), ownTotal: 1 },
];

test.describe('SQ-410: Validate the client filter of the invoice list', () => {
  let otherApi: ApiFixture | undefined;

  // Each fixture deletes its own rows: the API answers 404 for another user's row, which cleanup() accepts as done.
  test.afterEach(async ({ api }) => {
    for (const owner of [api, otherApi]) {
      if (!owner) {
        continue;
      }
      const failures = [...await owner.invoices.cleanup(), ...await owner.clients.cleanup()];
      for (const failure of failures) {
        console.warn(`Teardown: ${failure}`);
        test.info().annotations.push({ type: 'teardown-failure', description: failure });
      }
    }
    otherApi = undefined;
  });

  for (const { label, buildQuery, ownTotal } of foreignClientQueries) {
    test(`SQ-447: should give the same empty answer when the clientId of ${label} is unknown or belongs to another user`, atcDetails, async ({ api }) => {
      expect(config.testUserB.email).not.toBe(config.testUser.email);
      otherApi = new ApiFixture({ request: api.request });
      const { prefix, ownClientId, ownInvoiceId, foreignClientId, foreignInvoiceId, foreignOwnerToken }
        = await new InvoicesSteps().createDraftsForTwoUsers({ api, otherApi, testKey: 'SQ447' });
      const query = buildQuery(prefix);

      const [, ownerView] = await api.invoices.listInvoices({ ...query, clientId: foreignClientId });
      expect(ownerView.data?.map(invoice => invoice.id)).toEqual([foreignInvoiceId]);
      const [, ownView] = await otherApi.invoices.listInvoices({ ...query, clientId: ownClientId });
      expect(ownView.data?.map(invoice => invoice.id)).toContain(ownInvoiceId);
      expect(ownView.pagination?.total).toBe(ownTotal);

      await otherApi.invoices.listNothingForForeignClient({ query, foreignClientId, foreignInvoiceId, foreignOwnerToken });
    });
  }
});
