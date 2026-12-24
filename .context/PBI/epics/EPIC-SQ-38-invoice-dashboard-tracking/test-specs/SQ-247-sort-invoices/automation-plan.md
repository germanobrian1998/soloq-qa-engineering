# Test Automation Plan: SQ-247

> Ticket: SQ-247, Sort invoices by column
> Type: integration (API)
> Created: 2026-12-23
> Backend read: `../upex-soloq` at `origin/staging` 3b16163e (`src/app/api/invoices/route.ts`, `src/app/api/invoices/[id]/route.ts`, `src/app/api/clients/[id]/route.ts`, `src/platform/supabase/server.ts`, `src/lib/validations/invoice.ts`, `middleware.ts`)

## 1. Ticket Summary

- What to test: who can read `GET /api/invoices` when sort parameters are sent.
- Acceptance criteria touched: AC5 ("each user sees only their own invoices").
- TC source gate: SQ-399 and SQ-393 read `Candidate`, each with a `Verdict signed:` ROI comment (2026-12-23).

### Route behaviour (evaluation order)

| # | Step | Result |
|---|------|--------|
| 1 | Client from the `Authorization: Bearer` header, else from the cookies | - |
| 2 | `auth.getUser()` fails or has no user | 401 `{ "error": "No autorizado" }`, before any query parameter is read |
| 3 | `page` (default 1), `limit` (default 20, clamped 1 to 50) | - |
| 4 | `dateFrom` / `dateTo` invalid | 400 |
| 5 | `sortBy`: `created_at`, `updated_at`, `issue_date`, `due_date`, `total`, `invoice_number`, `status`, `urgency`; anything else falls back to `created_at`. `sortOrder`: `asc`, anything else is `desc` | - |
| 6a | `search` set: reads all visible invoices, filters in code by invoice number, client name or client email (case-insensitive substring), pages in code | 200 |
| 6b | No `search`: database paging with an exact count | 200 |

- Response: `{ data: Invoice[], pagination: { page, limit, total, totalPages } }`. Each row carries every `invoices` column, `user_id` included.
- Both branches filter only `deleted_at is null` and join the client. **Neither filters by `user_id`**: isolation depends on RLS, on `invoices` and also on `clients` through the inner join. If only the `invoices` policy broke, the hidden client could still drop A's rows, so SQ-393 proves that the list does not leak, not that each policy is intact. The policy is not in the app repo's migrations; the SQ-42 plan read it in `pg_policies`, and it was not read again here.

### Staging probe (2026-12-23, read-only, unauthenticated)

| Request | Answer |
|---------|--------|
| `sortBy=total&sortOrder=asc`, no credentials | 401 `{"error":"No autorizado"}` |
| `sortBy=due_date&sortOrder=asc`, no credentials | 401, same body |
| `sortBy=due_date&sortOrder=asc`, invalid bearer | 401, same body |

## 2. Architecture Decisions

### Component Strategy

| Decision | Value | Rationale |
|----------|-------|-----------|
| Component | Extend `tests/components/api/InvoicesApi.ts` | Same resource; no new Api component |
| Steps | New `tests/components/steps/InvoicesSteps.ts`, `createDraftsForTwoUsers({ api, otherApi })` | The SQ-393 setup runs 6 ATCs, and `kata-architecture.md` section 8 makes 5 or more a Step. The test instantiates it; it is not registered in a fixture and has no `@atc` |
| Fixture | `{ api }` | No browser, so no session cookie can authenticate SQ-399 |
| Test file | `tests/integration/invoices/sortInvoices.test.ts` | verbFeature |
| User B | A second `new ApiFixture({ request: api.request })` (lint rule `kata/no-raw-page-in-spec` forbids `request` in a spec; `api.request` is the fixture's own guarded context), logged in with `otherApi.auth.authenticateSuccessfully(config.testUserB)` | See below |
| Trace | `test.use({ trace: 'off' })` at file level | `InvoicesSteps`, called from this file, types user B's password. `trace` is a worker option and cannot be set inside a `describe` |

### Two users with data: one `ApiFixture` per user

SQ-278 swaps the token on the single `api` fixture, which works because user B creates nothing there. Here both users own data, and the swap has a trap: `cleanup()` deletes every created id with the current token and accepts 404 as done. RLS answers 404 for another user's row, so a cleanup under the wrong token **leaves the data and reports nothing**.

| Option | Verdict |
|--------|---------|
| Second `ApiFixture` instance for user B | **Chosen**. Each instance keeps its own token and its own list of created ids, so each cleanup runs as the owner. No framework change; the login is the same app login as SQ-278 |
| Swap the token on `api` | Rejected: silent residue, as above |
| Store the token next to each created id | Rejected: changes `InvoicesApi` and `ClientsApi` cleanup for one test |

### SQ-399 against SQ-279 and SQ-350

SQ-279 is `POST /invoices/{id}/send` without a session and asserts that nothing was sent. SQ-399 is a read of the list and asserts that no data comes back: other endpoint, other action, own ATC. SQ-350 (SQ-245, not automated) sends the date range to this same endpoint; if it is ever signed, it is one more query for this ATC's helper, under its own key.

## 3. ATC Registry

### Existing ATCs (Reuse)

| ATC ID | Component | Method | Use |
|--------|-----------|--------|-----|
| SQ-9001 | AuthApi | `authenticateSuccessfully` | Login as user B; `body.user.id` is `{user_id_b}` |
| SQ-9021 | ClientsApi | `createClientSuccessfully` | One client per user |
| SQ-9031 | InvoicesApi | `createInvoiceSuccessfully` | One draft for A, two for B |

`InvoicesSteps` calls all three. SQ-399 and SQ-393 were not in `kata-manifest.json` before this scope.

### New ATCs (Create), both in `InvoicesApi`

| ATC ID | Method | Fixed assertions |
|--------|--------|------------------|
| SQ-399 | `rejectListWithoutSession(query)` | 401; body equals `{ error: 'No autorizado' }`, so no `data` and no `pagination` |
| SQ-393 | `listOwnInvoicesOnly({ query, ownerId, ownInvoiceId, foreignInvoiceId, foreignOwnerToken })` | in order: every page 200; foreign invoice not listed; no row with another `user_id`; the walk is complete (unique ids = `pagination.total`, same total on every page); own invoice listed; every number contains `query.search` when one is sent; the foreign invoice, read with its owner's token, is still a live draft |

### New Helpers (No @atc)

| Component | Method | Returns | Description |
|-----------|--------|---------|-------------|
| InvoicesApi | `listInvoices(query)` | `[APIResponse, ListInvoicesBody]` | One page |
| InvoicesApi | `listEveryInvoicePage(query)` | `[APIResponse, ListInvoicesBody][]` | `limit=50`, page 1 to its `totalPages`; stops after page 1 when that answer has no pagination |
| InvoicesSteps | `createDraftsForTwoUsers({ api, otherApi })` | `{ prefix, ownerId, ownInvoiceId, foreignInvoiceId, foreignOwnerToken }` | Setup of SQ-393: A's draft, B's login, B's two drafts |

The existing `getSendState(invoiceId, authToken)` helper reads A's draft inside SQ-393, as SQ-278 does.

### Types (`api/schemas/invoices.types.ts`)

The OpenAPI spec is wrong for this route: it declares `{ invoices, total, page, totalPages }` and omits `user_id` and `invoiceNumber`. Hand-written, each with the one-line reason the file already uses:

- `ListInvoicesQuery`: the generated query type. The spec declares `sortBy` and `sortOrder` since SQ-358, so the hand-written fields were removed on 2026-12-24
- `ListedInvoice`: `Invoice & { user_id: string }`
- `ListInvoicesBody`: `Partial<InvoiceErrorResponse>` plus optional `data` and `pagination`
- `CreateInvoiceRequest`: add optional `invoiceNumber`

## 4. Test Data Strategy

| Precondition | Pattern | How |
|--------------|---------|-----|
| No session (SQ-399) | None | `api.clearAuthToken()`, or `api.setAuthToken('invalid-token')` |
| Draft of user A | Generate | client + `DataFactory.createInvoice({ clientId, invoiceNumber: '<prefix>-A' })` as A |
| Draft of user B | Generate | the same as B, `<prefix>-B` |
| Second draft of user B | Generate | the same client of B, under another random `SQ393-` prefix. The search must leave it out, so an ignored search fails |

- **Prefix**: `SQ393-<8 hex>` from `randomUUID()`. With the suffix it is 16 characters. The app allows 20, and only letters, digits, `-`, `_` and `/`.
- Numbers are unique per user, and a custom number outside the profile's prefix does not move the automatic numbering.
- No plan limit was found in the invoice or client creation routes at `origin/staging`.
- Default `example.com` client emails are fine: nothing is sent.

### Cleanup

`afterEach`, for A and then for B if B was created: `invoices.cleanup()` (hard delete of drafts), then `clients.cleanup()` (soft delete; the client row stays with `deleted_at`). Failures become `teardown-failure` annotations, as in `sendInvoiceEmail.test.ts`. The test creates B's fixture and passes it to `InvoicesSteps`, so a setup that throws halfway is still cleaned, each user's rows with that user's token.

### Concurrency

- `workers: 1` inside a run. Across runs (CI on other branches, manual sessions), user A is busy, but this scope never lists A's invoices: it only reads A's own draft by id.
- B's list is read with `limit=50`. While B owns 50 live invoices or fewer the walk is one request and cannot shift. Above that, a concurrent write as B between pages can break the completeness assertion: a visible failure, never a false pass.

## 5. Test Scenarios

### File: tests/integration/invoices/sortInvoices.test.ts

`describe('SQ-247: Validate invoice list sorting')`. SQ-399 has two tests and SQ-393 has three, so each variant declares its `atc` annotation in the test details (same reason as SQ-42).

| Test title | Rows | Test-level assertions |
|------------|------|-----------------------|
| `SQ-399: should answer 401 with no data when a sorted list is requested with <credentials>` | no credentials + `total asc`; an invalid bearer token + `due_date asc` | none |
| `SQ-393: should return only the own invoices when another user requests the same sorted list with <query>` | standard query, `total desc`; search query, `due_date asc`, `search=<prefix>`; date range query, `issue_date desc`, `dateFrom=2000-01-01` | B's email differs from A's |

**Tags**: SQ-399 `@critical`. SQ-393 has none, although its Gherkin says `@critical`: that tag puts a test in `smoke.yml`, which does not pass user B's variables, and `config.testUserB` would throw. SQ-278 is untagged as well. SQ-393 runs in regression (`test:integration`).

## 6. Test-Design Checklist (the two signed cases only)

| Line | Answer |
|------|--------|
| P1, P2, P5 | Yes: both cases are risks beyond "the list sorts" |
| P3 | Yes: concrete users, data and queries |
| P4 | Yes: AC5 has further Tests in SQ-247, outside this scope |
| EP | Yes. Credentials: none, invalid. Query: standard branch, standard branch with `dateFrom`, search branch. Gap note: an expired but well-formed token is not covered |
| BVA, BVA-D | N/A: no range or rounded value is under test |
| ST | N/A: a read, no transition |
| DT, PW | Reduced on purpose: sort field and direction do not interact with the session or owner check, so one sort per partition |
| PARAM | Yes: one ATC per TC, two rows for SQ-399 and three for SQ-393 |
| RISK | Yes: both P0. The date range row (2026-12-24) covers isolation with `dateFrom` on the standard query only (the risk of SQ-340, SQ-245); it does not show that the filter works. Gap note: isolation is not checked with a range plus a search, nor with `status` |
| OBS | Yes: every state is created by the test |
| SEED | Yes: data goes through the product's own API |

Gap notes are not new TCs.

## 7. Implementation Order

- [x] Types in `api/schemas/invoices.types.ts`
- [x] `listInvoices`, `listEveryInvoicePage`
- [x] SQ-399 ATC and tests
- [x] SQ-393 ATC and tests
- [x] `bun run kata:manifest`, then the file on staging, `bun run types:check`, `bun run lint:check`, `bun run repo:gates`

## 8. Success Criteria

- [x] Green on staging with zero retries, several repeats
- [x] SQ-393 is proven able to fail: swapping `ownInvoiceId` and `foreignInvoiceId`, passing A's id as `ownerId`, dropping the search, cutting rows from the list or deleting A's draft before the list turns it red (local checks, not committed)
- [x] After a run, neither user has a live invoice whose number starts with `SQ393-`

## 9. Risks

| Risk | Handling |
|------|----------|
| User B passes 50 live invoices and other runs write as B | The completeness assertion fails visibly; clean B's leftovers |
| Smoke does not run the isolation test | Adding user B's variables to `smoke.yml` is a separate change to a gate path |
| Interrupted run leaves drafts | The `SQ393-` prefix makes them easy to find |

## 10. Open Questions

None that block the code.
