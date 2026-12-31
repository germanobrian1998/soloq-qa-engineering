# Test Automation Plan: SQ-42

> Ticket: SQ-42, Send Invoice by Email with One Click
> Type: integration (API)
> Created: 2026-12-21
> Backend read: `../upex-soloq` (`src/app/api/invoices/**`, `src/app/api/clients/**`, `src/features/clients`, `src/lib/services`)

## 1. Ticket Summary

- What to test: `POST /api/invoices/{id}/send` and the rows it writes (`invoices`, `email_logs`, `invoice_events`).
- Acceptance criteria touched: AC2.1, AC3, AC3.1, AC3.4, AC5.1, AC5.2, AC7.2, AC8.1.
- Dependencies: none.
- TC source gate: all nine Tests read `Candidate` with a `Verdict signed:` ROI comment (Jira, read on 2026-12-21).

### Route behaviour (evaluation order)

| # | Check | Response |
|---|-------|----------|
| 1 | Auth (Bearer, else cookie) | 401 `No autorizado` |
| 2 | UUID format | 404 `Factura no encontrada` |
| 3 | Invoice visible (RLS) and `deleted_at` null | 404 `Factura no encontrada` |
| 4 | Status is `draft` | 400 `Solo se pueden enviar facturas en borrador. Estado actual: <status>` (no code) |
| 5 | Client set, not soft-deleted, has email | 400 (`CLIENT_DELETED` for the deleted client) |
| 6 | At least one item, PDF renders | 400 / 413 / 500 |
| 7 | Claim: update `draft -> sent` | 409 `ALREADY_SENT` |
| 8 | Resend call, `email_logs` insert | 500 `EMAIL_SEND_FAILED`, claim released |
| 9 | `invoice_events` insert, then 200 | `data.{id, invoice_number, status, sent_at, email_message_id}` |

Log and event insert errors are swallowed by the route (it still answers 200), so the row assertions are load-bearing.

## 2. Architecture Decisions

### Component Strategy

| Decision | Value | Rationale |
|----------|-------|-----------|
| Component | Extend `tests/components/api/InvoicesApi.ts` | Same resource; manifest rule is extend, not duplicate. No new component |
| Fixture | `{ api }` | No browser. `InvoicesApi` and `ClientsApi` are already registered; `ApiFixture.ts` does not change |
| Test file | `tests/integration/invoices/sendInvoiceEmail.test.ts` | verbFeature |
| Preconditions | `InvoicesSteps.createDraftToSend` and `removeCreatedData` | Shared with the E2E file since section 12 |
| Row assertions | Supabase PostgREST with the caller's own access token and anon key | See below |
| Second user | `config.testUserB` | See below |
| Trace | `test.use({ trace: 'off' })` | The file types user B's password |

### Row assertions: PostgREST with the user's JWT

`GET /api/invoices/{id}` returns neither `sent_at`, email logs nor events. The JWT is already available: the `api-setup` project logs in through `AuthApi.authenticateSuccessfully` and the `{ api }` fixture sets it on every component (`this.authToken`). RLS (checked in `pg_policies`) limits `invoices` and `invoice_events` to the invoice owner, so no service role is needed. `email_logs` is different: its SELECT and INSERT policies are `user_id = auth.uid()`, and the route writes the **sender's** id. A log written by another user's send is therefore invisible to the invoice owner; only the sender can count it.

| Option | Verdict |
|--------|---------|
| `@step` helpers in `InvoicesApi` | **Chosen**. Token propagation and registration already work; ATCs can assert rows without composing another component |
| New read-only `InvoiceRecordsApi` | Rejected: needs registration and token propagation, and an ATC would have to reach into another component. Reconsider when a second resource needs REST reads |
| `dbhub` / direct Postgres | Rejected: privileged database credential in CI, bypasses RLS |

`getSendState(invoiceId, authToken?)` must **throw** when the invoice row is not visible or any read is not 200. Under RLS, reading as the wrong user returns empty lists, which would make "no email log" pass for nothing.

The `apikey` header builder is `supabaseRestHeaders()`, a `protected` method of `ApiBase` (already on `main`), shared by `AuthApi` and `InvoicesApi`. Every PostgREST call in `InvoicesApi` goes through `restRequest`, a `protected` method of `ApiBase` since SQ-64, which adds the user's token and replaces a no-response error with one that carries no headers.

ADR candidate (owner decides): "integration tests assert rows through PostgREST with the user's own token". It will be reused across tickets.

### Second test user (SQ-278)

- `config/variables.ts`: read `STAGING_USER_B_EMAIL`, `STAGING_USER_B_PASSWORD` (and `LOCAL_USER_B_EMAIL`, `LOCAL_USER_B_PASSWORD`), with `secondUserCredentialsMap` and `secondUserCredentialVarNames`, and a `get testUserB()` getter that throws the same kind of named error as `testUser`. No fallback to user A, no `test.skip`: a skipped isolation test reads as coverage.
- `.env.example` and `.env.schema`: declare the names, `@sensitive` on the passwords.
- `.github/workflows/{build,sanity,smoke,regression,edd-run}.yml`: pass the two staging names, in `edd-run.yml` also add the B password to the leak grep. Those are gate paths (`evidence.human.paths`), so the change is marked in the evidence record.
- In the test: keep `const ownerToken = api.authToken`, log in as B with `api.auth.authenticateSuccessfully(config.testUserB)`, call `api.setAuthToken(...)`, and restore `ownerToken` in a `finally` before teardown. The ATC reads the invoice row with the `ownerToken` it receives and counts the email logs as B. See `atc/SQ-278-reject-send-foreign-invoice.md`.

### API Details

| Aspect | Value |
|--------|-------|
| Endpoints under test | `POST /invoices/{id}/send` |
| Setup endpoints | `POST /clients`, `PUT /clients/{id}`, `DELETE /clients/{id}` (soft), `POST /invoices`, `POST /invoices/{id}/payments` |
| REST reads | `GET {SUPABASE_URL}/rest/v1/invoices?id=eq.<id>&select=status,sent_at,deleted_at`, `.../email_logs?invoice_id=eq.<id>`, `.../invoice_events?invoice_id=eq.<id>` |
| Types | `RecordPaymentRequest`, `UpdateClientRequest` (OpenAPI facades); `SendInvoiceBody` is hand-written because the spec declares a response the route does not return |
| Auth | Bearer; none for SQ-279 |
| Return pattern | `[response, body, payload]` for POST and PUT, `[response, body]` for GET and DELETE |

## 3. ATC Registry

### Existing ATCs (Reuse)

| ATC ID | Component | Method | Description |
|--------|-----------|--------|-------------|
| SQ-9001 | AuthApi | `authenticateSuccessfully` | Login as user B |
| SQ-9021 | ClientsApi | `createClientSuccessfully` | Own client per test |
| SQ-9031 | InvoicesApi | `createInvoiceSuccessfully` | Own draft per test |
| SQ-9032 | InvoicesApi | `getInvoiceSuccessfully` | Stored total (SQ-269 paid), final status (SQ-258) |

Before this ticket, no id in SQ-258..SQ-282 appeared in `kata-manifest.json` or `tests/`.

### New ATCs (Create), all in `InvoicesApi`

| ATC ID | Method | Fixed assertions |
|--------|--------|------------------|
| SQ-258 | `sendInvoiceSuccessfully({ invoiceId, invoiceNumber, recipientEmail })` | 200; `data.status` sent; `sent_at` and `email_message_id` non-empty; row sent with same instant; exactly 1 log: `sent`, recipient, `resend_message_id` = message id, `attachment_name` `Invoice-<number>.pdf`, size > 0; exactly 1 `sent` event |
| SQ-268 | `sendInvoiceConcurrently(invoiceId)` | one 200; loser 409 `ALREADY_SENT` or 400 non-draft (owner decision, section 11); row sent; 1 `sent` log; 1 `sent` event |
| SQ-269 | `rejectSendForNonDraftInvoice({ invoiceId, status })` | 400; error contains the status message; status, `sent_at`, log ids and event ids unchanged (read before and after) |
| SQ-272 | `rejectSendForDeletedClient(invoiceId)` | 400; code `CLIENT_DELETED` (message not asserted, section 11); draft, `sent_at` null; 0 logs |
| SQ-277 | `rejectSendForUnavailableInvoice(invoiceId)` | 404; exact message; for every partition, the count of all `email_logs` rows visible to the caller with `created_at` at or after the server time read before the send is unchanged |
| SQ-278 | `rejectSendForForeignInvoice({ invoiceId, ownerToken })` | 404; body equals `{ error: 'Factura no encontrada' }`; the count of the caller's (user B's) own `email_logs` rows with `created_at` at or after the server time read before the send is unchanged; read with the owner's token: draft, `sent_at` null; a send of a random unknown id also answers 404 with an equal body |
| SQ-279 | `rejectSendWithoutSession({ invoiceId, ownerToken })` | 401; error `No autorizado`; read with the owner's token: draft, `sent_at` null, 0 logs |
| SQ-281 | `failSendWhenProviderRejects(invoiceId)` | 500; code `EMAIL_SEND_FAILED`; non-empty error; draft, `sent_at` null; exactly 1 `failed` log whose `error_message` equals the response error; 0 `sent` events |
| SQ-282 | `resendInvoiceAfterFailureSuccessfully({ invoiceId, recipientEmail })` | 200, sent; row sent; exactly 1 `failed` + 1 `sent` log, the latter to `recipientEmail`; 1 `sent` event |

ATCs never call ATCs. They share the `postSend` helper.

Limit of SQ-277: for the malformed and non-existent partitions the 404 is the real check. `email_logs.invoice_id` has a foreign key to `invoices` and the route swallows a failed log insert, so a send for such an id could not leave a log row; there the count only detects a send of another invoice. For the soft-deleted partition the invoice row exists, so the count is meaningful.

Limit of SQ-279: the 0-logs assertion cannot detect an anonymous send. RLS rejects a log insert without a session (`user_id = auth.uid()`) and the route swallows that error, so no row would exist to find. The 401, the `draft` status and the null `sent_at` are the real checks.

Limit of SQ-281: it passes on any failure the route reports as `EMAIL_SEND_FAILED`, not only a rejected recipient. The test uses an `example.com` recipient to cause the failure, but it does not match Resend's text, so an outage or an exhausted quota gives the same result. The title promises only what is checked.

### New Helpers (No @atc)

| Component | Method | Returns | Description |
|-----------|--------|---------|-------------|
| ApiBase | `supabaseRestHeaders()` (protected, already on `main`) | headers | `apikey` plus JSON headers |
| InvoicesApi | `postSend(invoiceId)` | `SendResult`: `[APIResponse, SendInvoiceBody, SendInvoicePayload]` | Raw send; also used for setup in SQ-269 |
| InvoicesApi | `recordPayment({ invoiceId, amount })` | `[APIResponse, body, RecordPaymentRequest]` | `payment_method: 'cash'`, today's date; reach `paid` |
| InvoicesApi | `getSendState(invoiceId, authToken?)` | `InvoiceSendState` | Row, email logs, events; reads with `authToken`, by default the component's own |
| InvoicesApi | `countEmailLogs(filter)` | number | `Prefer: count=exact` for the caller, narrowed by the PostgREST filter |
| InvoicesApi | `getServerTime()` | ISO string | Server `Date` header; lower bound of the SQ-277 and SQ-278 counts |
| InvoicesApi | `softDeleteInvoiceRecord(invoiceId)` | rows updated | PostgREST `PATCH deleted_at`; see section 11 |
| InvoicesApi | `keepUndeletableAsResidue()` | `InvoiceResidue[]` (`{ id, reason }`) | Reads `status` and `deleted_at` of each created invoice, drops the non-draft and the soft-deleted ones from the teardown list and returns each id with its reason; an unread one stays listed |
| ClientsApi | `deleteClient(id)` | `[APIResponse, body]` | Soft delete |
| ClientsApi | `updateClient({ id, payload })` | `[APIResponse, body, UpdateClientRequest]` | Fix the email (SQ-282) |

## 4. Test Data Strategy

Everything is **Generate**: a send is irreversible, so no existing invoice may be discovered and consumed.

| Precondition | Pattern | How | Feasibility |
|--------------|---------|-----|-------------|
| Sendable draft, 1 or 2 items | Generate | file-local `createDraft(api, { email, itemCount })`: client + `DataFactory.createInvoice`, items cut to `itemCount` | Feasible |
| `sent` invoice (SQ-269) | Modify | draft, then `postSend`; assert 200 in the test | Feasible, 1 email |
| `paid` invoice (SQ-269) | Modify | draft, `postSend`, file-local `payInFull` (`recordPayment` of the stored total; route accepts only `sent`/`overdue`), assert 201 | Feasible, 1 email |
| Soft-deleted client (SQ-272) | Modify | draft, then `DELETE /clients/{id}` | Feasible |
| Soft-deleted invoice (SQ-277) | Modify | draft, then PostgREST `deleted_at` | No product route (`DELETE /invoices/{id}` is a hard delete). RLS `invoices_update_own` allows it, and the staging runs confirm that no column grant or trigger blocks it (1 row updated) |
| Malformed / unknown id (SQ-277) | Generate | literal `not-a-uuid`, random UUID v4 | Feasible |
| Foreign draft (SQ-278) | Generate | A creates, B sends | Needs user B (no business profile or data needed) |
| Failed previous attempt (SQ-282) | Generate | `failSendWhenProviderRejects`, then `updateClient` | Feasible |

### Recipients

- Success: `delivered+sq42-<unique>@resend.dev`. The label is required because an active client email is unique per user (409 otherwise). The send route only checks that the email is non-empty. Resend documents `+label` support and that test sends count against quota.
- Rejection: the `DataFactory.createClient()` default, already `@example.com`. Staging QA recorded that Resend rejects only `example.com`. The default must therefore never be used for a send that is meant to succeed.

### Data helper and types

- `InvoicesSteps.deliverableEmail()` returns the labelled `resend.dev` address, passed as the `email` override of `DataFactory.createClient`. `DataFactory` does not change.
- `tests/components/api/InvoicesApi.ts`: `InvoiceResidue`, `InvoiceSendState`, `SendResult`.
- `api/schemas/invoices.types.ts`: `RecordPaymentRequest`, from the generated OpenAPI type, and the hand-written `InvoiceRow`, `EmailLogRow`, `InvoiceEventRow`, `SendInvoiceBody` (200 data plus `error?`, `code?`) and `SendInvoicePayload`.

### Quota per run

6 accepted sends (SQ-258 x2, SQ-269 x2, SQ-268 x1, SQ-282 x1) and 2 rejected attempts (SQ-281, and the failed step of SQ-282).

### Cleanup and residue

| Entity | Teardown | Note |
|--------|----------|------|
| Draft invoice | `invoices.cleanup()` (hard delete, cascades items, logs, events) | Works |
| Sent / paid invoice | None: the API answers 400 | `afterEach` calls `keepUndeletableAsResidue()` whatever the test outcome and adds a `residue` annotation per id |
| Soft-deleted invoice (SQ-277) | None: `DELETE` answers 404 | Row stays; same `residue` annotation, with the soft-delete reason |
| Client | `clients.cleanup()` (soft delete) | Works even with sent invoices |

Order: residue by real state, invoices, then clients, with user A's token. `afterEach` must restore the token captured in `beforeEach`.

### Serial and parallel

`workers: 1` and `fullyParallel: false` already hold. Data is per test, so only SQ-277 (user A) and SQ-278 (user B) depend on account-wide state (`countEmailLogs`): a send by the same account at the same time can break them. SQ-268 is the only intentional parallelism, inside one test.

## 5. Test Scenarios

### File: tests/integration/invoices/sendInvoiceEmail.test.ts

Fixture: `{ api }`. `describe('SQ-42: Validate send invoice by email')`. Tag `@critical` only on SQ-258 and SQ-279 (the Gherkin `@smoke` cases), so smoke does not spend quota on the whole file.

SQ-258, SQ-269 and SQ-277 each spread one TC over several tests, and the SQ-282 test also runs the SQ-281 ATC, so every variant and the SQ-281 test declare their `atc` annotation in the test details. `@atc` adds the annotation only when the method starts: without the declaration, a variant that fails in setup would leave no trace and Xray would get PASSED from its siblings.

| Test title | ATCs / helpers | Test-level assertions |
|------------|----------------|-----------------------|
| `SQ-279: should return 401 and send nothing when there is no session` | `clearAuthToken`, `rejectSendWithoutSession`, restore | none |
| `SQ-277: should return 404 and send nothing when the invoice id is <case>` (malformed, non-existent, soft-deleted) | `rejectSendForUnavailableInvoice` | soft-deleted case: setup updated 1 row |
| `SQ-278: should return 404 and send nothing when the draft belongs to another user` | login B, `rejectSendForForeignInvoice`, restore | B differs from A |
| `SQ-272: should return 400 and send nothing when the client was soft-deleted` | `deleteClient`, `rejectSendForDeletedClient` | setup response 200 |
| `SQ-281: should keep the draft when the provider rejects the send` | `failSendWhenProviderRejects` | none |
| `SQ-258: should send the invoice when the draft has <n> item(s)` (1, 2) | `sendInvoiceSuccessfully`, `getInvoiceSuccessfully` | `GET` invoice shows `sent` |
| `SQ-282: should send on retry when the client email is fixed` | `failSendWhenProviderRejects`, `updateClient`, `resendInvoiceAfterFailureSuccessfully` | client update 200 |
| `SQ-269: should return 400 and send nothing when the invoice is <status>` (sent, paid) | `postSend`, (`payInFull`), `rejectSendForNonDraftInvoice` | setup responses 200 / 201 |
| `SQ-268: should send exactly one email when two send requests race` | `sendInvoiceConcurrently` | none |

SQ-282 reuses the SQ-281 ATC as its precondition, so its run also reports a SQ-281 result.

## 6. Implementation Order

One commit per box. Phase 2 writes no comments in code except a toolchain directive or one line of WHY the code cannot express (Critical Rule #18), uses import aliases only, at most 2 positional parameters, and reads credentials only through `@variables`.

- [x] `config.testUserB`, `.env.example`, `.env.schema`
- [x] Types and the file-local `deliverableEmail()`
- [x] `ApiBase.supabaseRestHeaders`, `ClientsApi` helpers, `InvoicesApi` helpers
- [x] Rejection ATCs and tests (SQ-279, 277, 272, 281)
- [x] SQ-278 ATC and test
- [x] Sending ATCs and tests (SQ-258, 282, 269, 268)
- [ ] CI workflow secrets
- [ ] `bun run kata:manifest`, then `bun run test <file>`, `bun run types:check`, `bun run lint:check`, `bun run repo:gates`
- [ ] TMS: `start_automation` before the first code; `create_pr` when the PR opens; `merged` only on the production branch

## 7. Success Criteria

- [ ] The 9 TCs automated, each with its own `@atc` key
- [ ] Row assertions fail when read as a non-owner (no empty-list false pass)
- [ ] KATA compliance, `{ api }` fixture, no hardcoded waits, aliases
- [ ] Green on staging with zero retries, SQ-268 repeated several times to measure flakiness
- [ ] No real inbox used

## 8. Risks

| Risk | Impact | Handling |
|------|--------|----------|
| SQ-268 loser reads after the winner's claim and gets 400 instead of 409 | Resolved | Observed on staging; owner accepted 400 or 409 (section 11), one email stays mandatory |
| Resend quota exhausted or provider outage | Sending cases fail | Limit tags, check the plan before scheduling regression |
| `resend.dev` recipients on staging | Resolved | The staging runs sent to `delivered+<label>@resend.dev` successfully (SQ-258, SQ-269, SQ-268, SQ-282) |
| Missing B secrets in CI | SQ-278 fails by name | Add secrets before merge |
| Residue grows on user A (sent, paid, soft-deleted) | Dashboard totals, list size | Accepted unless the owner wants a purge job |

## 9. Divergences (TC vs code)

1. SQ-277 soft-deleted partition cannot be produced through the product.
2. SQ-268 / AC7.2: 409 is guaranteed only when both requests read `draft` before the claim.
3. SQ-258 and SQ-281 Gherkin include UI assertions (toast, dialog, list, "Enviar Factura" hidden); this API scope does not cover them, including what SQ-258 absorbed from SQ-259.
4. The Gherkin ROI lines read "signed 2026-12-22"; the Jira comments are dated 2026-12-21. No effect on the gate.

## 10. Open Questions

1. **Open for CI** (user B's variables are declared in `config/variables.ts`; the workflows do not pass them yet). Does user B already exist and confirmed on staging, and who adds the CI secrets (repository and `edd-staging`)?
2. **Answered (section 11): acceptable, partition kept.** Is a test-only PostgREST write of `deleted_at` acceptable for SQ-277? If not, that partition stays manual.
3. **Answered (section 11): no, both stay short of AUTOMATED until their UI assertions are covered or trimmed.** May SQ-258 and SQ-281 move to `automated` with API coverage only, or do their UI assertions need an E2E test first?
4. **Residue answered (section 11): accepted. The Resend plan is still open.** Which Resend plan does staging use, and may sent/paid residue accumulate?

## 11. Owner decisions (2026-12-22)

- SQ-277 soft-deleted partition: kept. The test sets `deleted_at` through PostgREST with the user's own token.
- SQ-258 and SQ-281: API assertions automated now. Their UI assertions are not covered here, so both stay short of AUTOMATED until an E2E test covers them or `/test-documentation` trims their Gherkin.
- `supabaseRestHeaders()` move to `ApiBase`: done first through `/framework-development`, then consumed by this plan.
- Plan approved with these answers, including real Resend sends to `delivered+<label>@resend.dev`, sent/paid residue on staging, and SQ-268 expecting 409 (the SQ-268 part is superseded by the next bullet).
- SQ-268 (2026-12-22, after the Phase 3 staging run returned [200, 400]): the losing request may answer 409 ALREADY_SENT or 400 (non-draft); AC7.2 only requires a non-success answer. Exactly one email and one sent event stay mandatory. The TC Gherkin and title in Jira follow.
- Phase 3 review fixes approved in one batch: POST methods return [response, body, payload], both generics declared, SQ-281/SQ-269/SQ-278/SQ-258 assertions tightened, helpers above ATCs, scoped log count, SQ-272 asserts the code only.
- Review round 3 fixes approved (2026-12-22): SQ-258, SQ-269 and SQ-277 declare the `atc` annotation on every variant; the SQ-278 comparison with an unknown id moves inside its ATC; SQ-278 counts user B's own email logs instead of reading the owner's; SQ-281 is retitled to "provider rejects the send", with its limit stated; the soft-deleted SQ-277 invoice is annotated as residue.

## 12. UI coverage of SQ-258 and SQ-281 (2026-12-25, approved by the owner)

Closes divergence 3 and the owner decision in section 11: both TCs reach AUTOMATED once their UI assertions run in an E2E test. The API tests stay as they are.

**TC source gate**: both Tests are at `Pull Request` (resume), signed on 2026-12-21 in Jira, comments not edited since.
**Product read**: `upex-soloq` `origin/staging` at `29ebd513`.

### Decisions

| Decision | Value | Option it beat |
|----------|-------|----------------|
| Where the ATC id lives | It stays on the `InvoicesApi` ATCs. The UI methods are `@step`, and each E2E test declares the `atc` annotation in its details | `@atc` on the UI method: `kata:manifest:check` rejects one id on two methods. Moving the id to the UI also loses signal: when the ATC passes and a later test-level row assertion fails, the Xray payload still says PASSED. With the annotation alone, any failure once the E2E test body starts reports FAILED (both cases checked against `addUnfinishedAtcs`) |
| New TMS Tests for the UI | None | Splitting each TC: same precondition and action, so it is one TC, and new Tests would need a new ROI signature |
| Components | New `InvoiceDetailPage` and `InvoicesPage`, registered in `UiFixture` | One page class for both routes |
| Fixture | `{ test }`: API setup, UI action, row verification | `{ ui }`: no data setup |
| Item count | 2 items in the UI test | Repeating the 1-item boundary: the dialog does not depend on it, and the API test covers it |
| Tag | No `@critical` | Tagging it: smoke already sends SQ-258 through the API, so it would spend one more email per run |

Known limit: a passing E2E run adds no Xray result of its own. The PASSED comes from the API ATC, also when `ui-setup` fails or the E2E artifact is missing, so the E2E test never ran. The E2E job is then red or skipped, or `XrayImport` warns that the artifact is missing.

### Components

| Method | Fixed assertions |
|--------|------------------|
| `InvoiceDetailPage.goto(invoiceId)` | `invoice-detail-page` visible |
| `InvoiceDetailPage.confirmSend({ invoiceId, invoiceNumber, recipientEmail })` | Dialog names the number and the recipient; returns the intercepted `POST /send` response |
| `InvoiceDetailPage.expectStatus(status)` | Badge `invoice-status-badge-<status>`; `send-invoice-button` visible only on `draft` |
| `InvoiceDetailPage.expectToast(type, message)` | `success` or `error` toast with that text visible |
| `InvoiceDetailPage.expectSendDialogClosed()` | `send-invoice-dialog` hidden |
| `InvoicesPage.gotoFilteredBy(invoiceNumber)` | URL `/invoices?q=<number>`, list visible |
| `InvoicesPage.expectStatus(invoiceId, status)` | In `invoice-row-<id>`: that badge; `quick-send-<id>` visible only on `draft` |

### Tests: `tests/e2e/invoices/sendInvoice.test.ts`

| Test title | Setup | Assertions |
|------------|-------|------------|
| `SQ-258: should mark the invoice sent when the user confirms the send` | Client `delivered+<label>@resend.dev`, draft with 2 items | 200, `data.status` sent, `sent_at` and `email_message_id` non-empty; toast `Factura enviada correctamente`; dialog closed; the detail shows `sent` and no send button without a reload, and again after one; the list shows `draft` with its send action before and `sent` without it after; rows: invoice sent, exactly 1 `sent` log with the recipient and that message id, 1 `sent` event |
| `SQ-281: should show the provider error and keep the draft when the send is rejected` | Client on `example.com`, draft with 1 item | 500 `EMAIL_SEND_FAILED`; error toast shows the exact `error` of the response; the detail shows `draft` and the send button, before and after a reload; rows: draft, `sent_at` null, exactly 1 `failed` log with a non-empty message, no `sent` event |

- SQ-281 does not assert that the dialog stays open: the owner accepted that it closes.
- The exact log counts do not catch a double submit in SQ-258: the route refuses the second request before it writes a log. SQ-268 covers that race.
- `dueDate` is set 30 days ahead: the default can fall on today, and a sent invoice past due shows `overdue` instead of `sent`.

### Data and cost

Per run: 1 more accepted send, 1 more rejected attempt, 1 more sent invoice left on staging user A (not deletable, annotated as `residue`). Teardown as in section 4. The client-and-draft setup and the teardown move to `InvoicesSteps`, used by this file and by `sendInvoiceEmail.test.ts`.

### Order

- [x] Branch `test/SQ-42-send-invoice-ui`
- [x] Move the shared setup and teardown to `InvoicesSteps`; the integration file stays green
- [x] `InvoiceDetailPage`, `InvoicesPage`, `UiFixture`
- [x] SQ-281 test, then SQ-258 (quota is spent last)
- [x] Prove that the UI and row assertions can fail (table below)
- [x] `kata:manifest`, both files on staging with zero retries, types, lint, `repo:gates`
- [x] Review: three verifiers, spec and standards reviewers, separate verifier
- [ ] PR to `main`; after merge and green CI: `merged` transition, `+automated -automation-candidate` on both TCs

### Risks

| Risk | Handling |
|------|----------|
| The toast disappears after a few seconds | Assert it right after the response, before any reload |
| A manual session uses staging user A at the same time | Assertions are scoped to the invoice id |
| These sends can break the account-wide count of SQ-277 | Jobs run in sequence with one worker; do not run both suites in parallel |

### Failure proof (staging, simulated in the browser, 2026-12-25)

| Fault | Result |
|-------|--------|
| The send answers 200 but nothing is sent | SQ-258 red on the detail status |
| Same, and the detail shows `sent` | SQ-258 red on the list row |
| Same, and the list shows `sent` too | SQ-258 red on the stored rows |
| The detail stays on `draft` until a reload | SQ-258 red before the reload |
| The detail shows another recipient | SQ-258 red on the dialog |
| Toast hidden | SQ-258 and SQ-281 red |
| Detail shows `sent` after a rejected send | SQ-281 red |

---

## 13. Feedback of the send from the invoice list: SQ-459 (planned 2026-12-25, approved by the owner)

Bug-driven. SQ-458 showed that a send from the list gave no toast. It is fixed by `upex-soloq` PR 167 and retested in SQ-460.

**TC source gate**: SQ-459 is at `Candidate`; its signed ROI comment (15071) predates this plan.
**Product read**: `upex-soloq` `origin/staging` at `d2e10705`.

### Decisions

| Decision | Value | Option it beat |
|----------|-------|----------------|
| Where the ATC id lives | `@atc('SQ-459')` on a new `InvoicesPage` method. No API ATC owns this id, so the limit of section 12 does not apply and the run reports its own Xray result. Both tests also declare the `atc` annotation: without it, a test that fails in its setup is left out and the other one alone reports PASSED | `@step` plus annotation, as in section 12: it adds no PASSED result |
| One ATC or two | One, with the outcome as a parameter, called by two tests. The TC is one Scenario Outline with two rows | Two methods: `kata:manifest:check` rejects one id on two methods |
| Pending state | The request is held in the browser with `page.route`, the button is checked, then the request continues to the real API | A fixed wait, or a mocked answer that would hide an API change |
| Real sends | Both rows reach the provider | Mocked answers: cheaper, but blind to the real error text |
| Toast locator | Private to `InvoicesPage` | Moving it to `UiBase`, a file synced from the boilerplate |
| File | New `describe` in `tests/e2e/invoices/sendInvoice.test.ts` | A new file: same feature, setup and teardown |
| Tag | No `@critical` | Smoke would spend one more email per run |

### Component

`InvoicesPage.sendInvoiceFromList({ invoiceId, invoiceNumber, recipientEmail, outcome })`, `outcome` being `accepted` or `rejected`. The page is already filtered by the caller. Fixed assertions:

| Moment | `accepted` | `rejected` |
|--------|------------|------------|
| Dialog open | Names the number and the recipient | Same |
| Request held | Confirm button disabled, reads `Enviando...` | Same |
| Answer | 200 | 500 `EMAIL_SEND_FAILED`, non-empty `error` |
| Toast | `success`, `Factura enviada correctamente` | `error`, the `error` of the answer |
| Dialog | Hidden | Visible, confirm button enabled again |
| Row | `sent`, no send action | `draft` |

`InvoicesPage.expectStatus` checks the row after the dialog assertions. The toast is checked right after the answer, because it hides itself. Dialog and row are checked once the list has been read again: a rejected send leaves the row on `draft`, so the old list would pass.

Known limit: the ATC records PASSED before the stored rows are checked. If only that check fails, CI is red but Xray still shows PASSED.

### Tests

| Test title | Setup | Test-level assertions |
|------------|-------|-----------------------|
| `SQ-459: should show the error toast and keep the dialog open when the send from the list is rejected` | Client on `example.com`, draft with 1 item | Stored rows: draft, 1 `failed` log |
| `SQ-459: should show the success toast and close the dialog when the send from the list is accepted` | Client `delivered+<label>@resend.dev`, draft with 1 item | Stored rows: sent, 1 `sent` log |

Setup and teardown reuse `InvoicesSteps`. No new fixture, type or Steps method.

### Data and cost

Per run: 1 more accepted send, 1 more rejected attempt, 1 more sent invoice left on staging user A.

### Not covered

- SQ-461 (a finished send closes the dialog of another invoice). Its fix, `upex-soloq` PR 169, merged during this work; its test waits for the retest and its own ROI verdict.
- Section 12 says that the owner accepted a dialog that closes after a rejection. PR 167 changed that behaviour: the dialog now stays open. SQ-281 still passes and is not changed here.

### Order

- [x] Branch `test/SQ-459-list-send-toast`; SQ-459 to `In Automation`
- [x] ATC in `InvoicesPage`, then the rejected test, then the accepted one
- [x] Failure proof, simulated in the browser: toast hidden, dialog closed after a rejection, button not disabled while pending, row not updated (table below)
- [x] Red before green for the bug: remove the toast in the browser, because the unfixed build is no longer deployed on staging
- [ ] `kata:manifest`, the whole file on staging with zero retries, types, lint, `repo:gates`
- [ ] Review: three verifiers, spec and standards reviewers, separate verifier
- [ ] PR to `main`; after merge and green CI: `merged` transition, `+automated -automation-candidate`

### Failure proof (staging, simulated in the browser, 2026-12-25)

| Fault | Result |
|-------|--------|
| Toast hidden (the SQ-458 bug) | Both tests red on the toast |
| The dialog closes when the error toast appears | Rejected test red on the confirm button |
| Confirm button enabled while the request is held | Rejected test red on the pending state |
| The list keeps its first answer after the send | Accepted test red on the row status |
| The list shows `sent` after a rejected send (3 runs) | Rejected test red on the row status |
| The dialog stays after an accepted send | Accepted test red on the dialog |
