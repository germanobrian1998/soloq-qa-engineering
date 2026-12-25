import type { ListInvoicesQuery } from '@schemas/invoices.types';
import type { DraftLetter, DraftsToSort } from '@steps/InvoicesSteps';

import { InvoicesSteps } from '@steps/InvoicesSteps';
import { ApiFixture, config, expect, test } from '@TestFixture';

// SQ-393 types user B's password, and a trace would carry it into the published report.
test.use({ trace: 'off' });

// Declared up front because each TC runs in several tests: @atc annotates only when it starts, so a setup failure would go unreported.
function atcDetails(testId: string) {
  return { annotation: { type: 'atc', description: testId } };
}

const rejectedCredentials: {
  label: string
  apply: (api: ApiFixture) => void
  query: ListInvoicesQuery
}[] = [
  {
    label: 'no credentials',
    apply: api => api.clearAuthToken(),
    query: { sortBy: 'total', sortOrder: 'asc' },
  },
  {
    label: 'an invalid bearer token',
    apply: api => api.setAuthToken('invalid-token'),
    query: { sortBy: 'due_date', sortOrder: 'asc' },
  },
];

const sortedQueries: { label: string, buildQuery: (prefix: string) => ListInvoicesQuery }[] = [
  {
    label: 'a standard query',
    buildQuery: () => ({ sortBy: 'total', sortOrder: 'desc' }),
  },
  {
    label: 'a search query',
    buildQuery: prefix => ({ sortBy: 'due_date', sortOrder: 'asc', search: prefix }),
  },
  {
    label: 'a date range query',
    buildQuery: () => ({ sortBy: 'issue_date', sortOrder: 'desc', dateFrom: '2000-01-01' }),
  },
];

// Two drafts per page, so every row splits a tie between two pages.
const PAGE_SIZE = 2;

const wholeSetRows: {
  label: string
  filter: (drafts: DraftsToSort) => ListInvoicesQuery
  rows: { sortBy: ListInvoicesQuery['sortBy'], sortOrder: ListInvoicesQuery['sortOrder'], order: DraftLetter[] }[]
}[] = [
  {
    label: 'total with the client filter',
    filter: ({ clientId }) => ({ clientId }),
    rows: [
      { sortBy: 'total', sortOrder: 'asc', order: ['E', 'D', 'B', 'C', 'F', 'A'] },
      { sortBy: 'total', sortOrder: 'desc', order: ['A', 'F', 'C', 'D', 'B', 'E'] },
    ],
  },
  {
    label: 'due date with the client filter',
    filter: ({ clientId }) => ({ clientId }),
    rows: [
      { sortBy: 'due_date', sortOrder: 'asc', order: ['E', 'A', 'F', 'D', 'C', 'B'] },
      { sortBy: 'due_date', sortOrder: 'desc', order: ['B', 'F', 'D', 'C', 'A', 'E'] },
    ],
  },
  {
    label: 'issue date with the client filter',
    filter: ({ clientId }) => ({ clientId }),
    rows: [
      { sortBy: 'issue_date', sortOrder: 'asc', order: ['F', 'E', 'D', 'C', 'B', 'A'] },
      { sortBy: 'issue_date', sortOrder: 'desc', order: ['F', 'E', 'D', 'C', 'B', 'A'] },
    ],
  },
  {
    label: 'total and due date with the search filter',
    filter: ({ prefix }) => ({ search: prefix }),
    rows: [
      { sortBy: 'total', sortOrder: 'asc', order: ['E', 'D', 'B', 'C', 'F', 'A'] },
      { sortBy: 'due_date', sortOrder: 'desc', order: ['B', 'F', 'D', 'C', 'A', 'E'] },
    ],
  },
];

test.describe('SQ-247: Validate invoice list sorting', () => {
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

  for (const { label, apply, query } of rejectedCredentials) {
    test(`SQ-399: should answer 401 with no data when a sorted list is requested with ${label}`, { tag: ['@critical'], ...atcDetails('SQ-399') }, async ({ api }) => {
      apply(api);

      await api.invoices.rejectListWithoutSession(query);
    });
  }

  for (const { label, buildQuery } of sortedQueries) {
    test(`SQ-393: should return only the own invoices when another user requests the same sorted list with ${label}`, atcDetails('SQ-393'), async ({ api }) => {
      expect(config.testUserB.email).not.toBe(config.testUser.email);
      otherApi = new ApiFixture({ request: api.request });
      const { prefix, ...drafts } = await new InvoicesSteps().createDraftsForTwoUsers({ api, otherApi, testKey: 'SQ393' });

      await otherApi.invoices.listOwnInvoicesOnly({ query: buildQuery(prefix), ...drafts });
    });
  }

  for (const { label, filter, rows } of wholeSetRows) {
    test(`SQ-371: should order the whole set when it is sorted by ${label}`, { tag: ['@critical'], ...atcDetails('SQ-371') }, async ({ api }) => {
      const drafts = await new InvoicesSteps().createDraftsToSort(api);

      for (const { sortBy, sortOrder, order } of rows) {
        await api.invoices.listWholeSetInOrder({
          query: { ...filter(drafts), sortBy, sortOrder },
          limit: PAGE_SIZE,
          expectedIds: order.map(letter => drafts.ids[letter]),
        });
      }
    });
  }
});
