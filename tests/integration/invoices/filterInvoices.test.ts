import type { ListBeyondLastPageArgs } from '@api/InvoicesApi';

import { randomUUID } from 'node:crypto';

import { DataFactory } from '@DataFactory';
import { expect, test } from '@TestFixture';

// Declared up front because SQ-351 runs in several tests: @atc annotates only when it starts, so a setup failure would go unreported.
const atcDetails = { annotation: { type: 'atc', description: 'SQ-351' } };

const OPEN_RANGE = { dateFrom: '2000-01-01' };
const EMPTY_RANGE = { dateTo: '2000-01-01' };

const sharedListRequests: (ListBeyondLastPageArgs & { label: string })[] = [
  { label: 'the next page of the list', query: {} },
  { label: 'page 999 of the list', query: {}, page: 999 },
  { label: 'the next page of a date range', query: OPEN_RANGE },
];

test.describe('SQ-245: Validate invoice list date range', () => {
  let invoiceNumber: string;

  test.beforeEach(async ({ api }) => {
    invoiceNumber = `SQ351-${randomUUID().slice(0, 8)}`;
    const [, client] = await api.clients.createClientSuccessfully(DataFactory.createClient());
    await api.invoices.createInvoiceSuccessfully(DataFactory.createInvoice({ clientId: client.id, invoiceNumber }));
  });

  test.afterEach(async ({ api }) => {
    const failures = [...await api.invoices.cleanup(), ...await api.clients.cleanup()];
    for (const failure of failures) {
      console.warn(`Teardown: ${failure}`);
      test.info().annotations.push({ type: 'teardown-failure', description: failure });
    }
  });

  for (const { label, ...request } of sharedListRequests) {
    test(`SQ-351: should answer 200 with no rows and the correct totals when ${label} is beyond the last one`, atcDetails, async ({ api }) => {
      const [, body] = await api.invoices.listNoRowsBeyondLastPage(request);

      expect(body.pagination?.total).toBeGreaterThanOrEqual(1);
    });
  }

  test('SQ-351: should answer 200 with no rows and the correct totals when the next page of a date range with a search is beyond the last one', atcDetails, async ({ api }) => {
    const [, body] = await api.invoices.listNoRowsBeyondLastPage({ query: { ...OPEN_RANGE, search: invoiceNumber } });

    expect(body.pagination).toMatchObject({ page: 2, total: 1, totalPages: 1 });
  });

  test('SQ-351: should answer 200 with no rows and zero totals when page 2 of a date range without invoices is requested', atcDetails, async ({ api }) => {
    const [, body] = await api.invoices.listNoRowsBeyondLastPage({ query: EMPTY_RANGE });

    expect(body.pagination).toMatchObject({ page: 2, total: 0, totalPages: 0 });
  });
});
