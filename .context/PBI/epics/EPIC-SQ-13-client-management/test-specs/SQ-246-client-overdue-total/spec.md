# CLM-T01: Client invoice history, access control (API integration)

| Field | Value |
|-------|-------|
| **Priority** | P0 |
| **Phase** | Standalone |
| **Items** | 2 TCs, 1 row each |
| **Dependencies** | None |
| **Requires** | Staging QA user A, staging user B (`STAGING_USER_B_EMAIL`, `STAGING_USER_B_PASSWORD`), `SUPABASE_URL`, `SUPABASE_ANON_KEY` |
| **Source** | Story: SQ-246 (Epic SQ-13), AC1 |

## Summary

Automates the signed Candidate Tests of SQ-246 at API level against `GET /api/clients/{id}/invoices`, the history that carries the client's invoices and totals. SQ-490: another user gets the same 404 as for an id that does not exist. SQ-491: a request without a session gets 401. Neither answer carries invoices or totals.

## Test Cases

> Bodies live in Jira. Run `bun run jira:sync-issues get SQ-246` if the copies are not on disk.

| TMS ID | Title | Type | Priority |
|--------|-------|------|----------|
| SQ-490 | should return 404 without invoices or totals when the client belongs to another user | Security / Isolation | P0 |
| SQ-491 | should return 401 without invoices or totals when there is no session | Negative | P1 |

Out of scope: every other SQ-246 Test (Deferred), and the page check of SQ-490, which its signed scope leaves out.

## Automation Plan

**Implementation order**: SQ-491 first (one client, no second login), then SQ-490.

**Shared fixtures**: `{ api }` as user A, plus a second `ApiFixture`: user B for SQ-490, no token for SQ-491.

**Blocked by**: nothing for local and regression runs. `smoke.yml` does not pass user B's variables, so SQ-490 is not tagged `@critical`.

## Acceptance Criteria

- [x] 2 TCs automated, one `@atc` per TC
- [x] Tests pass on staging with zero retries
- [x] Neither test can pass because the client is missing, and SQ-490 cannot pass because the invoice is missing
- [x] No client or draft left active under user A
