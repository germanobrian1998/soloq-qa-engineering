# Test Automation Plan: SQ-245

> Ticket: SQ-245, Filter invoices by issue date range
> Type: integration (API)
> Created: 2026-12-24
> Backend read: `../upex-soloq` at `origin/staging` be03e78c (`src/app/api/invoices/route.ts`)

## 1. Ticket Summary

- What to test: `GET /api/invoices` with a page after the last one.
- Acceptance criterion: AC4 ("a page beyond the filtered total pages shows an empty list with correct totals").
- TC source gate: SQ-351 is `Candidate` with a `Verdict signed:` ROI comment older than this run.

### Route behaviour

| Branch | When | Past the last page |
|--------|------|--------------------|
| Database paging | no `search` | When the page starts after the total, PostgREST answers `PGRST103`; the route then counts again and answers 200, `data: []`. Before SQ-356 it answered 500 |
| In-memory paging | `search` set | An empty slice, 200. Never had the bug |

## 2. Architecture Decisions

| Decision | Value | Rationale |
|----------|-------|-----------|
| Component | Extend `InvoicesApi` | Same resource |
| Fixture | `{ api }` | No browser |
| Steps | None | Setup is 2 ATC calls |
| Test file | `tests/integration/invoices/filterInvoices.test.ts` | verbFeature |
| Shared user | User A, with stable readings of the total | See below |

### Totals on a shared user

Other pipelines create and delete drafts for user A, so the total of a list without a search can move between two requests. The ATC reads page 1, the page under test, and page 1 again. When the three totals differ it waits a random time (0.1 to 1.5 s) and repeats the sequence. No new wait starts after 30 s. Each discarded attempt adds an `unstable-totals` annotation with the three totals to the report. Then it asserts that they are equal, with no tolerance. The status is asserted on every attempt, before the second reading, so a 500 is reported as a 500 and is never retried. The rows are asserted on the final attempt only, because a concurrent draft can open the requested page.

| Option | Verdict |
|--------|---------|
| Repeat until the three totals agree, then exact equality | **Chosen**: a delete plus a create between the readings (N, N-1, N) causes a new attempt and not a failure |
| Three attempts with no wait | Rejected in review round 3: they last about 4 s, so one overlapping pipeline can disturb all of them |
| Bracket: the total lies between two readings | Rejected in review round 1: fails on N, N-1, N |
| Compare with one reading | Rejected: fails when another pipeline writes in between |
| `clientId` filter to isolate the rows | Rejected: ties this case to SQ-410, which QA has not tested yet |
| User B | Rejected: adds a login and a second set of data for the same check |

Limits:

- The expected total is the total of page 1, as the signed Test says. A total that is wrong in the same way on every page is not detected in the database rows, except a constant offset, which the range without invoices detects (its total is the literal 0). For example, counting soft-deleted invoices would pass (SQ-335, Deferred). The search row has the literal total 1, but it runs the in-memory branch.
- When the total is a multiple of 20, the next page starts exactly at the total. PostgREST then answers 200 with no rows and not `PGRST103` (measured on staging on 2026-12-24), so the two next-page database rows do not run the SQ-356 path on that run. Page 999 and the range without invoices always do.
- Another pipeline that writes as user A during every attempt still fails the test, and the report shows the totals of each discarded attempt. The final attempt has no annotation: if a concurrent draft opened the requested page, the failure names the returned row and not the totals. The time limit and the random waits make this less likely; they do not exclude it.
- A wrong total on the requested page that corrects itself on a later attempt passes, and leaves an `unstable-totals` annotation. A returned row is ignored only when the totals of that attempt also differ.

## 3. ATC Registry

### Reuse

| ATC ID | Method | Use |
|--------|--------|-----|
| SQ-9021 | `ClientsApi.createClientSuccessfully` | Client of the draft |
| SQ-9031 | `InvoicesApi.createInvoiceSuccessfully` | One draft, so the total is at least 1 |

`listInvoices(query)` is the existing helper. New helper without `@atc`: `readPagination(query)`, which returns the totals of a page and throws when the list does not answer.

### Create

| ATC ID | Method | Fixed assertions |
|--------|--------|------------------|
| SQ-351 | `listNoRowsBeyondLastPage({ query, page? })` | in order: 200 on every attempt; then, on the final readings: `data` equals `[]`; both readings of page 1 have the same total; `totalPages` of page 1 equals its total divided by 20, rounded up; `pagination` equals the requested page, limit 20 and the totals of page 1; the requested page is higher than `totalPages`, and at least 2 |

`page` defaults to the page after the last one, or to 2 when the query has no matches, because page 1 is then a valid request.

### Types

`api/openapi-types.ts` is regenerated: the contract now declares `dateFrom`, `dateTo`, `sortBy`, `sortOrder` and the 400 response (SQ-358). `ListInvoicesQuery` becomes the generated query type, and its hand-written sort fields go away.

## 4. Test Data Strategy

| Precondition | Pattern | How |
|--------------|---------|-----|
| A draft that every row finds, except the range without invoices | Generate | client + `DataFactory.createInvoice({ clientId, invoiceNumber: 'SQ351-<8 hex>' })` |

Open range: `dateFrom=2000-01-01`. Empty range: `dateTo=2000-01-01`, earlier than every invoice of the user. So no chosen issue date and no SQL are needed. Cleanup in `afterEach`: `invoices.cleanup()`, then `clients.cleanup()`; failures become `teardown-failure` annotations.

## 5. Test Scenarios

### File: tests/integration/invoices/filterInvoices.test.ts

`describe('SQ-245: Validate invoice list date range')`

| Row | Query | Page |
|-----|-------|------|
| no filter | - | next after the last; test-level: total at least 1 |
| no filter, far page | - | 999; test-level: total at least 1 |
| a date range | `dateFrom` | next after the last; test-level: total at least 1 |
| a date range and a search | `dateFrom`, `search=<invoice number>` | next after the last; test-level: page is 2, total is 1 and totalPages is 1 |
| a date range without invoices | `dateTo=2000-01-01` | 2; test-level: page is 2, total is 0 and totalPages is 0 |

The open range matches every invoice, so its rows cannot show that the filter works. The range without invoices does it for `dateTo`: without the filter the total is not 0. No row proves `dateFrom` on its own; that check belongs to the Deferred filter Tests of SQ-245.

No `@critical` tag: SQ-351 has priority High and runs in regression (`test:integration`).

### Extra row in SQ-393 (approved by the owner)

`sortInvoices.test.ts` gets a third query for SQ-393: `dateFrom=2000-01-01` with `sortBy=issue_date`. It covers isolation with `dateFrom` on the standard query only (the risk of SQ-340, SQ-245 TC17, Deferred). It does not show that the filter works, and does not cover a range with a search. No change to the ATC method. The SQ-247 plan, its `atc/` file and the Gherkin of SQ-393 in Xray get the same row.

## 6. Test-Design Checklist (signed scope only)

| Line | Answer |
|------|--------|
| EP | Yes: the database branch with no range, an open range and a range without invoices; the in-memory branch with an open range and a search only |
| BVA | Yes: last page + 1, a far page and a list with zero pages. The last page itself has rows and is outside this TC |
| ST, DT, PW | N/A: a read; the filters do not interact with paging |
| PARAM | Yes: one ATC, five rows |
| RISK | Yes: prior bug SQ-356 |
| SEED | Yes: through the product's own API |

## 7. Implementation Order

- [x] Branch from `main`
- [x] SQ-351 to In Automation
- [x] Regenerate the API types, simplify `ListInvoicesQuery`
- [x] ATC and test file
- [x] SQ-393 row
- [x] `bun run kata:manifest`, staging run, types, lint, `bun run repo:gates`

## 8. Success Criteria

- [x] Green on staging, zero retries, three repeats
- [x] Red before green: on the deployment of upex-soloq `5ad3fcd2`, the build before PR 158, the four rows without a search fail with 500. The search row passes there, because that branch never had the bug
- [x] All five rows turn red on returned rows, a total that differs from page 1 and a wrong `totalPages` (local proxy, not committed). A zero total turns four rows red; in the range without invoices zero is the right value
- [x] The range without invoices turns red when the date filter is dropped. The other rows stay green there, as section 5 states
- [x] One changed total, or one returned row with a changed total, on the first attempt does not fail any row
- [x] With a total that goes up and down every 1 to 3 s (local proxy, simulated peer), the three rows on the shared list stay green
- [x] No live `SQ351-` draft after the run
