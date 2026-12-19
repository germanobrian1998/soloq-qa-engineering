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

- [ ] T1 Phase 3: `config/variables.ts`, `.env.schema`, `.env.example` (route: delegated writer; 3 non-trivial files)
- [ ] T2 Phase 4: `api:sync`, facades `auth.types.ts`, `clients.types.ts`, `invoices.types.ts`
- [ ] T3 Phase 5: `AuthApi`, `LoginPage`, `api-login.project.ts`, setups (blocked until the user fills `.env`)
- [ ] T4 Phase 6: `ClientsApi`, `InvoicesApi`, fixtures, example deletions, data, smoke
- [ ] T5 Phase 7: `kata:manifest`, workflows, `allurerc.mjs`, MCP parity
- [ ] T6 Phase 8: validation gate
- [ ] T7 Phase 9: genericness scan, `agent-project.md`, docs scrub, plan `COMPLETED`

## Acceptance

Completion gate of `.agents/skills/test-framework-adaptation/references/adaptation-workflow.md`.

## Progress

| Task | Route | Commit | Checks | Review |
| --- | --- | --- | --- | --- |

## Next step

T1.
