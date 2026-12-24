# INV-T03: Invoice list, page beyond the last one (API integration)

| Field | Value |
|-------|-------|
| **Priority** | P1 |
| **Phase** | Standalone |
| **Items** | 1 TC, 5 rows |
| **Dependencies** | None |
| **Requires** | Staging QA user A |
| **Source** | Story: SQ-245 (Epic SQ-38), AC4. Prior bug: SQ-356 |

## Summary

Automates SQ-351, the only signed Candidate of SQ-245, against `GET /api/invoices`. Asking for a page after the last one must answer 200 with no rows and the correct totals. Before the fix of SQ-356 the database branch answered 500.

## Test Cases

> Bodies live in Jira. Run `bun run jira:sync-issues get SQ-245` if they are not on disk.

| TMS ID | Rows | Type |
|--------|------|------|
| SQ-351 | no filter (next page, page 999), date range (next page), date range with search (next page), date range without invoices (page 2) | Boundary |

Out of scope: SQ-352 (Manual) and the 27 Deferred Tests of SQ-245.

## Acceptance Criteria

- [x] One `@atc('SQ-351')`, rows parameterized
- [x] Green on staging with zero retries
- [x] Proven able to fail on a 500, on totals that differ from page 1, on returned rows and on an ignored `dateTo`
- [x] No live draft left with the `SQ351-` prefix
