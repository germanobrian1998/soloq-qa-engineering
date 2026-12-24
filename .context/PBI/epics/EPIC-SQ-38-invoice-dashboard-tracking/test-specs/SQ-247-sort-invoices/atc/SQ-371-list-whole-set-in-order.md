# ATC Spec: SQ-371, listWholeSetInOrder

## Contract

```typescript
@atc('SQ-371')
async listWholeSetInOrder(
  { query, limit, expectedIds }: ListInOrderArgs,
): Promise<[APIResponse, ListInvoicesBody][]>
```

- Component: `InvoicesApi`.
- Precondition: `query` selects exactly the invoices of `expectedIds`, which are given in the expected order. An empty `expectedIds` throws, because the ATC would pass without a request.
- Action: `listInvoices({ ...query, limit, page })` for page 1 to `ceil(expectedIds.length / limit)`.

## Fixed assertions, per page

1. The status is 200.
2. The ids of the page equal their slice of `expectedIds`, in order. Over all the pages this also proves that each invoice appears once and none is missing.
3. `pagination` equals `{ page, limit, total, totalPages }`, computed from `expectedIds` and `limit`.

The order comes from the literal table of the TC and is never recomputed from the response.

## Data

`InvoicesSteps.createDraftsToSort(api)` creates one client and 6 drafts, one after the other because the order of creation decides ties. Tax rate 0 and one item, so the total is the unit price.

| Draft | Total | Due date |
|-------|-------|----------|
| A | 1000.00 | today + 10 days |
| B | 50.00 | today + 30 days |
| C | 99.99 | today + 20 days |
| D | 50.00 | today + 20 days |
| E | 9.00 | today + 5 days |
| F | 100.00 | today + 20 days |

It returns `{ clientId, prefix, ids }`, with `ids` keyed by letter. The API does not accept `issue_date`, so the six share it. If they do not (a run across midnight), or the response omits the date, the Step throws with that reason.

## Rows

`limit=2` gives 3 pages, and a tie is split between two pages in every row.

| Test | Query | `asc` | `desc` |
|------|-------|-------|--------|
| total, client filter | `clientId`, `sortBy=total` | E D, B C, F A | A F, C D, B E |
| due date, client filter | `clientId`, `sortBy=due_date` | E A, F D, C B | B F, D C, A E |
| issue date, client filter | `clientId`, `sortBy=issue_date` | F E, D C, B A | F E, D C, B A |
| search | `search=<prefix>` | `total`: E D, B C, F A | `due_date`: B F, D C, A E |

Each test runs the ATC twice over the same drafts, one per direction, so a run leaves 4 soft-deleted clients and not 8.

## Why these filters

`clientId` keeps the database paging branch free of the invoices that other runs create as the same user. `search` reaches the other branch, which orders in the database and pages in code.

## Not covered

- An invoice with no stored total (SQ-380): only SQL can create one, so the SQ-404 case itself stays out.
- `issue_date` with different dates: those rows check the order of ties only. A sort that ignores `issue_date` and orders by creation would pass them.
- The page (arrow, URL, focus).
