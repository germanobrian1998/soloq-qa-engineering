# Test Automation Plan: SQ-410

> Ticket: SQ-410, Filter invoices by client
> Type: integration (API)
> Created: 2026-12-25
> Backend read: `../upex-soloq` at `origin/staging` 29ebd513 (`src/app/api/invoices/route.ts`, `src/lib/validations/invoice-client-filter.ts`)

## 1. Ticket Summary

- What to test: the answer of `GET /api/invoices` when `clientId` belongs to another user.
- Acceptance criterion: AC5, "the client does not exist or belongs to another user: the API answers 200 with an empty list, the same in both cases".
- TC source gate: SQ-447 reads `Candidate`, with a `Verdict signed:` ROI comment of 2026-12-24.
- Route: the standard query and the search query apply `clientId` in two separate places, so each has a row. Neither filters by `user_id`. The full evaluation order is in the SQ-247 plan, section 1.

## 2. Architecture Decisions

| Decision | Value | Rationale |
|----------|-------|-----------|
| Component | Extend `InvoicesApi` | Same resource |
| Steps | Reuse `InvoicesSteps.createDraftsForTwoUsers`; it also returns `ownClientId` and `foreignClientId`, and takes the test key for its number prefix | Same setup as SQ-393; a copy would duplicate six ATC calls. The key in the prefix tells whose rows a failed cleanup left |
| Fixture | `{ api }` as user A, plus a second `ApiFixture` for user B | Same pattern and reason as SQ-393 (SQ-247 plan, section 2) |
| Types | The send response and database row types move from `InvoicesApi.ts` to `api/schemas/invoices.types.ts` | The ATC takes the component past the 500-line lint limit; these are contract types, like the ones already there |
| Test file | New `tests/integration/invoices/filterInvoicesByClient.test.ts` | It types user B's password, so it needs `trace: 'off'`. That is a worker option, set per file: adding the test to `filterInvoices.test.ts` would remove the traces of SQ-351 |
| Tag | No `@critical` | `smoke.yml` does not pass user B's variables, as for SQ-393 |

### Against SQ-393 and SQ-278

SQ-393 sends a sorted list without `clientId` and checks that no foreign row appears. SQ-278 sends an invoice of another user. SQ-447 is the only one that names another user's client in the request.

## 3. ATC Registry

Reused: SQ-9001 `authenticateSuccessfully`, SQ-9021 `createClientSuccessfully`, SQ-9031 `createInvoiceSuccessfully`, and the helpers `listInvoices` and `getSendState`.

| New ATC | Component | Method |
|---------|-----------|--------|
| SQ-447 | InvoicesApi | `listNothingForForeignClient({ query, foreignClientId, foreignInvoiceId, foreignOwnerToken })` |

Assertions: `atc/SQ-447-list-nothing-for-foreign-client.md`.

## 4. Test Data

Generated per test and deleted in `afterEach`, each user with their own fixture: one client and one draft for A, one client and two drafts for B. The clients stay as soft-deleted rows, as in every test that creates one.

## 5. Test Scenarios

| Row | Query |
|-----|-------|
| a standard query | `clientId` only |
| a search query | `clientId` and `search=<prefix>`, which matches the drafts of both users |

## 6. Implementation Order

1. `InvoicesSteps`: `testKey` argument and the two client ids; the SQ-393 test passes its key.
2. `InvoicesApi`: `ListForeignClientArgs` and the ATC.
3. The test file.
4. `bun run kata:manifest`, and the SQ-247 plan (new Step signature).

## 7. Proof that the test can fail

Local and not committed, through a proxy in front of staging (2026-12-25). Without a fault, both rows are green.

| Fault | Result |
|-------|--------|
| B's request for A's client answered with A's data | red, both rows |
| Foreign client answered with an empty list but `total` 1 | red, both rows |
| Unknown id answered with 404 | red, both rows |
| `clientId` ignored | red, both rows |
| Every filtered list answered empty | red, both rows, on the controls |
| `search` ignored | red, search row, on user B's control |

## 8. Risks

- The list joins `clients`, so if only the policy on `invoices` broke, the hidden client would still drop A's rows. The test proves that the answer does not leak, not that each policy is intact (same limit as SQ-393).
- Each row logs in as user B; user A's login is the shared `api-setup` one.
