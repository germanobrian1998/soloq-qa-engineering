# INV-T02: Sorted invoice list, access control (API integration)

| Field | Value |
|-------|-------|
| **Priority** | P0 |
| **Phase** | Standalone |
| **Items** | 2 TCs: 2 rows for SQ-399, 3 rows for SQ-393 |
| **Dependencies** | None |
| **Requires** | Staging QA user A, staging user B (`STAGING_USER_B_EMAIL`, `STAGING_USER_B_PASSWORD`), `SUPABASE_URL`, `SUPABASE_ANON_KEY` |
| **Source** | Story: SQ-247 (Epic SQ-38), AC5 |

## Summary

Automates the two signed Candidate Tests of SQ-247 at API level against `GET /api/invoices`. Both protect who can read the list, not the order of the rows: a request without a session gets nothing, and a second user who sends the same sorted request gets only their own invoices. The route has no user filter in code, so isolation rests on row level security alone.

## Test Cases

> Bodies live in Jira. Synced copies sit under the covering Story's `test-cases/`; run
> `bun run jira:sync-issues get SQ-247` if they are not on disk.

| TMS ID | Title | Type | Priority |
|--------|-------|------|----------|
| SQ-399 | should answer 401 with no data when a sorted list is requested without a session (no credentials, invalid bearer) | Negative | P0 |
| SQ-393 | should return only the own invoices when another user requests the same sorted list (standard query, search query, date range query) | Security / Isolation | P0 |

Out of scope: every other SQ-247 Test (Deferred, or not scored until the retest of SQ-404, SQ-405 and SQ-406), and the page checks of SQ-393, which its signed scope leaves out.

## Automation Plan

**Order**: SQ-399 first (no data, no login), then SQ-393.

**Shared fixtures**: `{ api }` as user A. SQ-393 adds a second `ApiFixture` instance for user B; `InvoicesSteps` builds its data.

**Blocked by**: nothing for local, sanity, regression and EDD runs. `smoke.yml` does not pass user B's variables, so SQ-393 is not tagged `@critical` (see the automation plan, section 5).

**Preconditions for the whole scope**: users A and B exist on staging and can create clients and invoices.

## Acceptance Criteria

- [x] 2 TCs automated, one `@atc` per TC, partitions parameterized
- [x] Tests pass on staging with zero retries
- [x] SQ-393 cannot pass on an empty or truncated list
- [x] No draft left under user A or user B
