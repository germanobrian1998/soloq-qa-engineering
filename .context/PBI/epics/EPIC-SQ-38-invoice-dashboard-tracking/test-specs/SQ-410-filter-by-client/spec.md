# INV-T04: Invoice list, client filter with another user's client (API integration)

| Field | Value |
|-------|-------|
| **Priority** | P0 |
| **Phase** | Standalone |
| **Items** | 1 TC, 2 rows |
| **Dependencies** | None |
| **Requires** | Staging QA user A, staging user B (`STAGING_USER_B_EMAIL`, `STAGING_USER_B_PASSWORD`), `SUPABASE_URL`, `SUPABASE_ANON_KEY` |
| **Source** | Story: SQ-410 (Epic SQ-38), AC5 |

## Summary

Automates the one signed Candidate of SQ-410 at API level against `GET /api/invoices`. A user who sends the id of another user's client as `clientId` gets the same empty answer as for an id that does not exist: no invoice leaks, and the answer does not reveal that the client exists. The route has no user filter in code, so this rests on row level security.

## Test Cases

> Bodies live in Jira. Run `bun run jira:sync-issues get SQ-410` if the copies are not on disk.

| TMS ID | Title | Type | Priority |
|--------|-------|------|----------|
| SQ-447 | should give the same empty answer when the clientId is unknown or belongs to another user (standard query, search query) | Security / Isolation | P0 |

Out of scope: the other 33 Tests of SQ-410 (Deferred). The client filter with a search on the user's own data (TC15, TC22) stays without automation, as signed.

## Acceptance Criteria

- [x] 1 TC automated with one `@atc`, partitions parameterized
- [x] Tests pass on staging with zero retries
- [x] SQ-447 cannot pass because the data is missing or the filter always answers empty
- [x] No client or draft left active under user A or user B
