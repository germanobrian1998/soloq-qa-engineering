# Test Automation Plan: SQ-246

> Ticket: SQ-246, See a client's overdue total in the invoice history
> Type: integration (API)
> Created: 2026-12-29
> Backend read: `../upex-soloq` at `origin/staging` fb954772 (`src/app/api/clients/[id]/invoices/route.ts`, `src/platform/supabase/server.ts`, `src/lib/utils/client-invoice-summary.ts`)

## 1. Ticket Summary

- What to test: who can read `GET /api/clients/{id}/invoices`.
- TC source gate: SQ-490 and SQ-491 read `Candidate`, each with a `Verdict signed:` ROI comment (2026-12-29).
- Route: client from the bearer header, else from the cookies. No user: 401 `{ "error": "No autorizado" }`. Client absent, soft-deleted or hidden by RLS: 404 `{ "error": "Cliente no encontrado" }`. Success: 200 `{ data: Invoice[], summary }`; drafts are in `data` and not in the totals. The queries filter by id, not by user: isolation rests on RLS.

## 2. Architecture Decisions

| Decision | Value | Rationale |
|----------|-------|-----------|
| Component | Extend `ClientsApi` | The route is under `/clients`. `InvoicesApi` is the alternative; it is at the size where the `max-lines` rule bites |
| Steps | None | The setup of each test is short, below the threshold of `kata-architecture.md` section 8. `createDraftsForTwoUsers` would create data for user B that SQ-490 does not use. Teardown reuses `InvoicesSteps.removeCreatedData` |
| Fixture | `{ api }` as user A | No browser and no storage state |
| User B (SQ-490) | `new ApiFixture({ request: api.request })`, `auth.authenticateSuccessfully(config.testUserB)`, `setAuthToken` | Same pattern as SQ-393 |
| No session (SQ-491) | A second `ApiFixture` that never gets a token | Beats `clearAuthToken` plus restore (SQ-279): the owner's token stays in place for teardown |
| Types | `ClientInvoicesBody` and `InvoiceHistorySummary`, hand-written in `api/schemas/clients.types.ts`, reusing `ListedInvoice` | The OpenAPI spec declares `{ invoices, total }`, which the route does not return |
| Test file | New `tests/integration/clients/readClientInvoiceHistory.test.ts` | New resource folder. `test.use({ trace: 'off' })`: SQ-490 types user B's password |
| Tags | None | SQ-490 cannot run in smoke; neither Test asks for `@critical` |

### Anonymous request

The route falls back to cookies when there is no bearer header. The `{ api }` request context loads no storage state, user A's login runs in `api-setup`, and a new `ApiFixture` holds no token. The ATC asserts both (no token, no `sb-` cookie) so the claim is checked on every run.

### Against SQ-447 and SQ-399

Those read `GET /api/invoices`. This route has its own session check and its own client lookup.

## 3. ATC Registry

Reused: SQ-9001 `authenticateSuccessfully`, SQ-9021 `createClientSuccessfully`, SQ-9031 `createInvoiceSuccessfully`, `InvoicesSteps.removeCreatedData`, `withholdForeignRows`.

| New ATC | Component | Method |
|---------|-----------|--------|
| SQ-490 | ClientsApi | `rejectHistoryOfForeignClient(foreignClientId)` |
| SQ-491 | ClientsApi | `rejectHistoryWithoutSession(clientId)` |

| New helper (no `@atc`) | Returns |
|------------------------|---------|
| `ClientsApi.getClientInvoices(clientId)` (`@step`) | `[APIResponse, ClientInvoicesBody]` |

The helper attaches the body to Allure through `withholdForeignRows`, as `listInvoices` does. Assertions: `atc/`.

## 4. Test Data

| Test | Pattern | Data |
|------|---------|------|
| SQ-490 | Generate | one client and one draft of user A; a random UUID as the unknown id. User B creates nothing |
| SQ-491 | Generate | one client of user A |

Cleanup: `afterEach` calls `removeCreatedData(api)`. The client stays as a soft-deleted row, as in every test that creates one.

## 5. Test Scenarios

### File: tests/integration/clients/readClientInvoiceHistory.test.ts

`describe('SQ-246: Validate access to the invoice history of a client')`

| Test title | Test-level assertions |
|------------|-----------------------|
| `SQ-490: should return 404 without invoices or totals when the client belongs to another user` | the emails of A and B differ; A gets 200, `data` ids equal `[draft]`, `summary` holds its four numeric totals |
| `SQ-491: should return 401 without invoices or totals when there is no session` | the owner gets 200 and `summary` holds its four numeric totals |

## 6. Implementation Order

1. Types in `api/schemas/clients.types.ts`.
2. `ClientsApi`: `getClientInvoices`, then the two ATCs.
3. The test file.
4. `bun run kata:manifest`, the file on staging, then types, lint and `repo:gates`.

## 7. Proof that the test can fail (Code phase, local, not committed)

| Fault | Expected |
|-------|----------|
| B's request made with A's token | SQ-490 red |
| Draft not created | SQ-490 red, on the owner control |
| Anonymous fixture given A's token | SQ-491 red, on the token guard |
| 404 or 401 body with an extra `summary` (proxy) | red |

## 8. Risks

- The route answers 404 before it reads invoices, so SQ-490 proves that the history does not leak, not that the policy on `invoices` is intact.
- SQ-490 logs in as user B; user A's login is the shared `api-setup` one.
- User B has no positive control. If every client lookup by B failed, SQ-490 would still get its 404. A permanent failure would hide a broken lookup; a short one, only during B's requests, could hide a leak for that run.
- SQ-491 covers a request with no credentials. A request with an invalid bearer token is not covered on this route.
