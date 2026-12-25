# INV-T01: Send invoice by email (API integration)

| Field | Value |
|-------|-------|
| **Priority** | P0 |
| **Phase** | Standalone |
| **Items** | 9 TCs |
| **Dependencies** | None |
| **Requires** | Staging QA user A, a second staging user B (SQ-278), `SUPABASE_URL`, `SUPABASE_ANON_KEY`, Resend configured on staging |
| **Source** | Story: SQ-42 (Epic SQ-37) |

## Summary

Automates the nine signed Candidate Tests of SQ-42 at API level against `POST /api/invoices/{id}/send`. Sending is irreversible, so the batch protects the happy path, the single-send guarantee, every rejection that must send nothing, data isolation, and recovery after a provider failure. The UI assertions in the Gherkin of SQ-258 and SQ-281 run in `tests/e2e/invoices/sendInvoice.test.ts` (automation plan, section 12).

## Test Cases

> Bodies live in Jira. Synced copies sit under the covering Story's `test-cases/`; run
> `bun run jira:sync-issues get <KEY>` if they are not on disk.

| TMS ID | Title | Type | Priority |
|--------|-------|------|----------|
| SQ-279 | should return 401 and send nothing when there is no session | Negative | P0 |
| SQ-277 | should return 404 when the invoice id is malformed, unknown or soft-deleted (3 partitions) | Negative | P1 |
| SQ-278 | should return 404 when the draft belongs to another user | Negative | P0 |
| SQ-272 | should return 400 CLIENT_DELETED when the client was soft-deleted | Negative | P1 |
| SQ-258 | should send and mark the invoice sent when the draft is sendable (1 and 2 items) | Positive / Boundary | P0 |
| SQ-269 | should return 400 naming the status when the invoice is sent or paid | Negative / State | P0 |
| SQ-268 | should send exactly once when two requests race | Concurrency | P0 |
| SQ-281 | should keep the draft and log a failed email when the provider rejects | Negative | P0 |
| SQ-282 | should succeed on retry when the client email is fixed after a failure | Recovery | P1 |

Out of scope: every other SQ-42 Test (Deferred or not scored).

## Automation Plan

**Order**: rejections that send no email first (SQ-279, SQ-277, SQ-278, SQ-272), then the provider rejection (SQ-281), then the sending cases (SQ-258, SQ-282, SQ-269, SQ-268). Quota is only spent once the cheap cases are green.

**Shared fixtures**: `{ api }`. Each test creates its own client (`ClientsApi.createClientSuccessfully`) and draft (`InvoicesApi.createInvoiceSuccessfully`).

**Blocked by**: nothing locally. In CI, SQ-278 needs `STAGING_USER_B_EMAIL` and `STAGING_USER_B_PASSWORD` passed by the workflows (separate framework PR).

**Preconditions for the whole scope**: user A exists on staging and can create clients and invoices.

## Acceptance Criteria

- [ ] 9 TCs automated, one `@atc` per TC, data variants parameterized
- [ ] Tests pass on staging with zero retries
- [ ] No successful send targets a real inbox
- [ ] Local run is optional evidence: it needs a local app with its own Resend key (not verified)
