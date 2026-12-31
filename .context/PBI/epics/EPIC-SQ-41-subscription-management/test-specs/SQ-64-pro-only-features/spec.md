# SUB-T01: Reminder settings, write access without Pro (API integration)

| Field | Value |
|-------|-------|
| **Priority** | P0 |
| **Phase** | Standalone |
| **Items** | 2 TCs, 5 tests: SQ-540 with 2 rows, SQ-538 with 3 rows |
| **Dependencies** | None |
| **Requires** | Staging QA user A on the Free plan with a `reminder_settings` row, `SUPABASE_URL`, `SUPABASE_ANON_KEY` |
| **Source** | Story: SQ-64 (Epic SQ-41), AC5 |

## Summary

Automates the signed Candidate Tests of SQ-64 at API level. SQ-540: `PUT /api/reminder-settings` refuses a caller without Pro access, whether the route or the table rule stops the write. SQ-538: the database refuses the same write when the app is bypassed. In both, the stored row stays the same.

## Test Cases

> Bodies live in Jira. Run `bun run jira:sync-issues get SQ-64` if the copies are not on disk.

| TMS ID | Title | Type | Priority |
|--------|-------|------|----------|
| SQ-540 | should refuse to save reminder settings when the caller has no Pro access | Security / Authorization | P0 |
| SQ-538 | should keep the stored reminder settings unchanged when they are written directly given a Free user | Security / Authorization | P0 |

Out of scope: every other SQ-64 Test (Deferred), and the plan states that need seeded data (payment pending, cancelled after the end, ended), which the signed scope leaves out.

## Automation Plan

**Implementation order**: SQ-540 first, then SQ-538.

**Shared fixtures**: `{ api }` as user A, plus a second `ApiFixture` without a token for the "not signed in" row of SQ-540.

**Blocked by**: nothing.

## Acceptance Criteria

- [x] 2 TCs automated, one `@atc` per TC
- [x] Tests pass on staging with zero retries
- [x] No test can pass because the row is missing or the filter matches nothing
- [x] If a rule fails, teardown tries to restore the row of user A, and fails naming the values when it cannot
