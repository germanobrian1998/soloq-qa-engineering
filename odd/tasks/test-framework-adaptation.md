# test-framework-adaptation

Locator: `odd/tasks/test-framework-adaptation.md` · Engram mirror: `odd/test-framework-adaptation/tasks`

## Objective

Adapt the KATA boilerplate to upex-soloq: Supabase auth, real env URLs, OpenAPI facades, Client + Invoice components, `@critical` smoke, CI, Allure name, docs. Approved plan: `.context/reports/test-framework-adaptation-plan.md`.

## Constraints

- Secrets by name only; the user types every value into `.env`.
- Synced files (`config/variables.core.ts`, `.env.core.schema`, `scripts/lib/api-login-core.ts`, `docs/core/**`) are never edited.
- TDD: off (no project or session setting found). Functional checks per phase.
- Delivery: branch `chore/test-framework-adaptation`, one work-unit commit per task, PR into `main` (policy `forbidden`, merge mode `auto`). Strategy `ask-on-risk`. Forecast ~900 authored lines (deletions of example files dominate).
- RDD: on (default). `gentle-ai review assess` after each commit.

## Tasks

- [x] T1 Phase 3: `config/variables.ts`, `.env.schema`, `.env.example` (route: delegated writer; 3 non-trivial files)
- [x] T2 Phase 4: `api:sync`, facades `auth.types.ts`, `clients.types.ts`, `invoices.types.ts`
- [x] T3 Phase 5: `AuthApi`, `LoginPage`, `api-login.project.ts`, setups (verified on staging)
- [x] T4 Phase 6: `ClientsApi`, `InvoicesApi`, fixtures, data, smoke (smoke 10/10 on staging, twice)
- [x] T5 Phase 7: `kata:manifest`, workflows, `allurerc.mjs`, MCP parity (GitHub secrets push and reporting mode left to the user)
- [x] T6 Phase 8: validation gate (step 12 "no re-login on the second run" not met by design: shipped setups mint per run; within-run reuse holds)
- [x] T7 Phase 9: genericness scan, `agent-project.md`, docs scrub, plan `COMPLETED`

## Acceptance

Completion gate of `.agents/skills/test-framework-adaptation/references/adaptation-workflow.md`.

## Progress

| Task | Route | Commit | Checks | Review |
| --- | --- | --- | --- | --- |
| T1 | delegated writer + inline fix | `7df7f2d` | `vars:check` 0, `vars:env:check` 0, `vars:schema:check` 0, `types:check` 0; `test:env:check` pending user values | medium, under_budget (70 lines) |
| T2 (+T3 code, T4 deletions) | delegated writers | `c23a852` | `types:check` 0, `lint:check` 0, `oxlint:check` 0, `kata:manifest:check` 0 | high, granted: approved + acknowledged (lineage `review-1fda5deb3e48f8f2`); boundary now `c23a852` |
| Review fixes | delegated writer | `6acf30f` | `types:check` 0, `lint:check` 0, `oxlint:check` 0, `kata:manifest:check` 0, `vars:schema:check` 0 | medium, under_budget (51 lines) |
| T4 code | delegated writer | `0e16321` | `types:check` 0, `lint:check` 0, `oxlint:check` 0, `kata:manifest:check` 0; `playwright --list` shows SQ-9121 in smoke-api | medium, under_budget (264 lines) |
| T5 | inline (mechanical: env lines in 4 workflows, one string in `allurerc.mjs`) | `b0a308e` | `format:check` 0, `edd:workflows:check` 0, `agents:compat:check` 0, `harness:env:check` 0, `kata:manifest:check` 0 | high, granted: approved + acknowledged (lineage `review-110bfb4a58e75cda`, range `6acf30f..b0a308e`); boundary now `b0a308e` |
| T7 part: `agent-project.md` | inline | `f7fff52` | `instructions:check` 0 | medium, under_budget |
| Second review fixes | delegated writer | `64283fb` | `types:check` 0, `lint:check` 0, `oxlint:check` 0, `kata:manifest:check` 0, `playwright --list` 0 | medium, under_budget |
| Steps folder kept | inline | `94c652c` | `docs:check` 0 (README names `tests/components/steps/`), `repo:check` 0 | under_budget |
| T3/T6 runtime | inline (3 one-line pins from observed responses) | see git log | `api:login staging` ok (expires_in 604800); `api-setup` 3/3, `ui-setup` 3/3; `test:smoke` 10/10 twice; observed invalid login 400 `invalid_credentials`, no-token 401 `no_authorization`; `repo:check` 0; unit 93/93; genericness scan all ADAPTED | high, granted: approved + acknowledged (lineage `review-e79589ccc6c0ecc0`, range `b0a308e..b5d0b45`) |
| Third review fixes | inline | see git log | `types:check` 0, `lint:check` 0, unit 93/93, `api:login staging` ok | pending assess |

Review follow-ups (third review, advisory): fixed: TTL fallback `3600` disagreed with the 7-day config (now a named constant with its WHY), a JSON `null` body escaped `authenticate` as a TypeError (now logged, returns null). Not taken now: hard-fail on teardown failures, shared cleanup helper, envelope type name, unit coverage of the project `authenticate` (it is proved on staging; a stubbed test is a follow-up).
| T6 part: unit suite | inline | `7c5d473` | `bun test --parallel` 93/93 (was 10 failing on the branch, 0 on main), `lint:check` 0, `types:check` 0 | medium, under_budget (166 lines since `b0a308e`) |

Rationale unit fix: two synced tests assumed shipped project files. `scripts/api-login.test.ts` imported the project adapter, which now imported `config/variables` before the test set its credentials, and drove the core POST path that `authenticate` replaces; `tests/utils/stepReport.test.ts` expected the shipped `PROJ-112` id. The adapter now loads config lazily, the test runs the core path with `authenticate: undefined`, the id expectation is `SQ-9012`, and both test files are in `updater.protected_paths` so `bun sync` does not revert them (drift rows will show upstream changes).

Review follow-ups (second review, advisory): fixing now: smoke cleanup leaks records when a post-create assertion fails and teardown ignores DELETE results (R3/R4), `authenticate` hook catch wraps token extraction and logs up to 200 chars of a token body (R1/R2/R3), vacuous item-count and `client.id` TypeError in `InvoicesApi` (R3), duplicated status assert in the smoke (R2), unexplained hand-written invoice types and `taxRate` constant (R2). Not taken: smoke round-trip of every field (R3, the smoke stays a thin `@critical` check; field-level checks belong to the invoice suite).

Rationale T1: `SUPABASE_*` are commented in `.env.example` and not `@required` in `.env.schema`, the same pattern as `STAGING_BASE_URL` and the `*_USER_*` pair. A `@required` key broke `vars:schema:check` on every checkout without values (pre-commit and CI), and an uncommented key fails `vars:env:check` because `VAR_MANIFEST` is synced. Auth code must fail by name when they are empty.

Review follow-ups (advisory, from the T2 review): fixed now: Allure attachment leaks `access_token`/`refresh_token` (R1), relative URL in attachments (R2), duplicated TTL (R2), schema consumer docs (R2), `token_type` TypeError (R3), unguarded JSON parse (R3). Deferred to T3 runtime verification: pin the invalid-login status and `error_code` (R3/R4, 429 must not pass), pin the no-token status (R3). `dashboard-page` confirmed in `upex-soloq/src/app/(app)/dashboard/page.tsx`.

Rationale T2: the real Supabase user is flat, so the new facades broke `AuthApi`, two reference specs and `example.types.ts`. No split compiled alone, so the facades, the auth wiring and the example removal share one commit. `api-login.project.ts` uses the `authenticate` hook (last resort): the core only builds `apiUrl + loginEndpoint` and Supabase lives on its own host, so the project stops receiving upstream fixes to the request phase. Placeholder ATC ids `SQ-9001`+ until `/test-documentation` creates the real TCs.

## Next step

Push the branch and open the PR into `main` (user's decision). Before CI can run the staging checks, the user sets the GitHub Secrets listed in the plan's Results block.
