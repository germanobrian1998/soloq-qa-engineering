# INV-T02: Sorted invoice list, access control and order (API integration)

| Field | Value |
|-------|-------|
| **Priority** | P0 |
| **Phase** | Standalone |
| **Items** | 3 TCs: 2 rows for SQ-399, 3 rows for SQ-393, 8 rows for SQ-371 |
| **Dependencies** | None |
| **Requires** | Staging QA user A, staging user B (`STAGING_USER_B_EMAIL`, `STAGING_USER_B_PASSWORD`), `SUPABASE_URL`, `SUPABASE_ANON_KEY` |
| **Source** | Story: SQ-247 (Epic SQ-38), AC5 (SQ-399, SQ-393) and AC2 (SQ-371) |

## Summary

Automates the three signed Candidate Tests of SQ-247 at API level against `GET /api/invoices`. SQ-399 and SQ-393 protect who can read the list: a request without a session gets nothing, and a second user who sends the same sorted request gets only their own invoices. The route has no user filter in code, so isolation rests on row level security alone. SQ-371 protects the order: the whole set comes back in the requested order over several pages, each invoice once.

## Test Cases

> Bodies live in Jira. Synced copies sit under the covering Story's `test-cases/`; run
> `bun run jira:sync-issues get SQ-247` if they are not on disk.

| TMS ID | Title | Type | Priority |
|--------|-------|------|----------|
| SQ-399 | should answer 401 with no data when a sorted list is requested without a session (no credentials, invalid bearer) | Negative | P0 |
| SQ-393 | should return only the own invoices when another user requests the same sorted list (standard query, search query, date range query) | Security / Isolation | P0 |
| SQ-371 | should order the whole set by the requested column and direction (total, due date and issue date with the client filter; total and due date with the search filter) | Functional | P0 |

Out of scope: every other SQ-247 Test (Deferred), an invoice with no stored total (SQ-404: only SQL can create one), different issue dates (the API does not accept one, so those rows check ties only), and the page checks of SQ-393, which its signed scope leaves out.

## Automation Plan

**Order**: SQ-399 first (no data, no login), then SQ-393, then SQ-371.

**Shared fixtures**: `{ api }` as user A. SQ-393 adds a second `ApiFixture` instance for user B; `InvoicesSteps` builds its data, and the six drafts of SQ-371.

**Blocked by**: nothing for local, sanity, regression and EDD runs. `smoke.yml` does not pass user B's variables, so SQ-393 is not tagged `@critical` (see the automation plan, section 5).

**Preconditions for the whole scope**: users A and B exist on staging and can create clients and invoices.

## Acceptance Criteria

- [x] 3 TCs automated, one `@atc` per TC, partitions parameterized
- [x] Tests pass on staging with zero retries
- [x] SQ-393 cannot pass on an empty or truncated list
- [x] SQ-371 fails when the sort, the direction, the tie order or the paging is wrong
- [x] No draft left under user A or user B
