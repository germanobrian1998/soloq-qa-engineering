---
id: project
title: 'Project-specific instructions'
load_when: 'anything specific to this project: its own conventions, guardrails, environments or vocabulary not covered by another section'
triggers: []
paths: []
---

# Project-specific instructions

> Project-owned overlay. The boilerplate delivers this file once and never overwrites it; every other file in this folder is synced from upstream. Write this project's own rules here, one heading per topic, instead of editing `AGENTS.md` or a synced section. Knowledge about the system under test belongs in a project context skill (`<aspect>-context`), not here.

Add `triggers:` regex sources to the frontmatter above when a rule here should be routed by keyword (the hook reads them), and keep every `NEVER` / `MUST` line reachable: cite `Rule #N`, binding: `/<skill>`, or enforced: `bun run <script>` (checked by `bun run instructions:check`).

## Project context skills

One row per skill this project authored: the `<aspect>-context` skills `project-context` mode `context-skill` creates, and any other skill the project added. The skill router in `agent-skills-and-mcps.md` is synced, so `bun sync` overwrites a row written there; this file is never overwritten. Add each skill's trigger phrases to `triggers:` above as regex sources too, so the hook routes this file when a prompt names them. `bun run instructions:check` fails a row whose `.agents/skills/<slug>/SKILL.md` does not exist.

| Skill | Trigger | Purpose |
|---|---|---|

## Context maps

The system under test is described by generated maps, read through `bun run context:map <skill>` (`--list` for sections, `--section <id>` for one). Regenerate or refresh them with `/project-context`.

| Map | Skill | Covers |
|---|---|---|
| Domain | `business-domain-context` | business vocabulary, actors, value proposition |
| Infra | `infra-context` | architecture, environments, CI/CD, NFRs |
| Data | `business-data-context` | entities, flows, state machines, triggers, integrations |
| E2E | `business-e2e-context` | personas, journeys, feature inventory, business rules |
| API | `business-api-context` | auth model, endpoint groups, error conventions, API journeys |

The Master Test Plan lives in the `QA Master Test Plan` Epic description in Jira (key: `qa.qa_epics.master_test_plan_epic.key` in `.agents/project.yaml`), cached by `bun run jira:sync-issues`.

## Test framework adaptation

The KATA framework is adapted to upex-soloq by `/test-framework-adaptation`. The plan and its discovery gaps live in `.context/reports/test-framework-adaptation-plan.md` (local, gitignored); `bun run kata:manifest` lists the components.

- Auth: Supabase Auth, token in the response body. API login posts to `{SUPABASE_URL}/auth/v1/token?grant_type=password` with the `apikey` header (`SUPABASE_ANON_KEY`); the app API takes `Authorization: Bearer <access_token>`. The app has no login route of its own. The token is minted per run; its lifetime is `config.auth.tokenLifetimeSeconds` in `config/variables.ts`.
- `scripts/api-login.project.ts` uses the `authenticate` hook because the core builds only `apiUrl + loginEndpoint` and Supabase lives on its own host. Upstream fixes to the core's request phase do not reach this project.
- `AuthApi` calls Supabase with `this.request` directly: `ApiBase` helpers always prefix `apiUrl`. Allure attachments of auth responses redact `access_token` and `refresh_token`.
- `SUPABASE_URL` and `SUPABASE_ANON_KEY` are project variables: declared in `.env.schema` without `@required` and commented in `.env.example`, because `cli/lib/variables-manifest.ts` is synced and `vars:schema:check` loads the schema in pre-commit and CI. Auth code fails by name when they are empty.
- First entities: `ClientsApi` and `InvoicesApi`, with the `@critical` smoke in `tests/integration/invoices/`. Facades come from the OpenAPI spec the app serves at `/api/openapi` (`bun run api:sync`); every response body is wrapped as `{ data, error, details }`.
- ATC ids in the `SQ-9xxx` range are placeholders until `/test-documentation` creates the real Test issues.
- Local and staging share one Supabase project: data a test creates in one is visible in the other, so tests clean up what they create.

## Project Assessment (Phase 1)

Assessment Date: 2026-12-15

### Testing Maturity: 1/4
- Current state: Basic (no unit or component tests in the app; a small Playwright suite lives in the product `qa/` folder)
- Test files: 3 in the product `qa/tests/` (about 6 tests: client creation e2e, dashboard e2e, auth session integration)
- Frameworks: Playwright (KATA layout, Allure reporter); no Jest or Vitest
- Coverage: unknown (no coverage tooling configured)

### Documentation State: Good
- README: yes
- API docs: yes (OpenAPI generated from Zod, served by the app; `.context/api-documentation.md`)
- Architecture: yes (`.context/SRS/architecture-specs.md`, `docs/architectures/`)
- Setup guide: yes (README Quick Start, `docs/setup/`)

### Code Quality
- [x] ESLint: configured
- [x] Prettier: configured
- [x] TypeScript: strict
- [x] Pre-commit hooks: configured (husky + lint-staged: ESLint and Prettier)

### CI/CD Maturity: Moderate
- Workflows exist for build checks (qa type-check, lint, test listing), smoke (nightly), regression (nightly) and sanity (manual). None of them builds or type-checks the Next.js app itself, and none runs unit tests (there are none).

### Identified Risks

| Risk | Severity | Evidence (path only) | Mitigation |
|------|----------|----------------------|------------|
| Thin automated coverage of money-handling logic (invoice totals, payments, status transitions) | HIGH | upex-soloq/src/lib/utils/invoice-calculations.ts, upex-soloq/src/app/api/invoices/ | Prioritize API and integration tests for invoices and payments in the master test plan |
| Base database schema and RLS policies not versioned; only 6 incremental migrations | HIGH | upex-soloq/supabase/migrations/ | Live staging checked 2026-12-18: RLS on in all 11 tables, policies present. Still ask owners to export the baseline. QA DB roles bypass RLS, so isolation is tested only with real user sessions |
| Overdue status is derived, never written by any job; DB enum value `overdue` is unused by code | MEDIUM | upex-soloq/src/lib/utils/overdue.ts | Test overdue as a derived rule at API and UI level |
| Recurring reminders and Pro billing are marketed but have no server implementation (schema columns only) | MEDIUM | upex-soloq/src/components/landing/reminders-section.tsx, upex-soloq/src/types/supabase.ts | Confirm scope with the product owner before writing tests against them |
| App not built, linted or type-checked by CI | MEDIUM | upex-soloq/.github/workflows/build.yml | Raise with the product team; add a PR gate in the QA pipeline |
| Several open bugs on validation and discount rules recorded in the product PBI mirror | MEDIUM | upex-soloq/.context/PBI/bugs/ | Feed into regression candidates at Phase 4 |
| `.env.example` omits variables the code reads (`RESEND_API_KEY`, `NEXT_PUBLIC_SUPABASE_URL`) | LOW | upex-soloq/.env.example | Document in the infra map |

No hardcoded secret was found: the only pattern hit is placeholder help text (`upex-soloq/cli/xray/commands/auth.ts`).

### Phase Prioritization

- Phase 1: Normal, single repo with usable PRD, SRS and generated types
- Phase 2: Extended, the base schema is absent from the repo and must come from the live database
- Phase 3: Normal, the OpenAPI contract is generated and served by the app
- Phase 4: Extended, coverage is thin and money logic is the main risk

### Blockers
- [ ] `dbhub` and `openapi` MCP servers failed to connect in the discovery session; reconnect before Phase 2.
- [ ] Production URL and default branch of the product repo to be confirmed by the owner.
