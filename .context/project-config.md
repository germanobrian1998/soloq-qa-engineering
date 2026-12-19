# Project Configuration

> Project: {{PROJECT_NAME}}
> Generated: 2026-12-15

## Repositories

The product is one Next.js repository: frontend pages and backend API routes live together, so frontend and backend point at the same repo (`.agents/project.yaml`).

| Repository | URL | Branch | Purpose |
|------------|-----|--------|---------|
| {{FRONTEND_REPO}} | https://github.com/upex-galaxy/upex-soloq | staging (working branch; default branch not verified) | Web application (App Router pages, `src/app/`) |
| {{BACKEND_REPO}} | https://github.com/upex-galaxy/upex-soloq | staging | API services (Next.js route handlers, `src/app/api/`) |

The product repo also carries its own `qa/` folder (a KATA-style Playwright suite) and a `.context/` tree (PRD, SRS, PBI mirror, incident reports). This QA repo is the successor workspace for QA engineering.

## Tech Stack

### Frontend
- Framework: Next.js 16 (App Router), React 19
- Language: TypeScript 5.9 (`strict: true`)
- Styling: Tailwind CSS 4 + shadcn/ui on Radix UI primitives
- State: TanStack Query 5, React Context (auth), React Hook Form + Zod
- UI language: Spanish (LATAM)

### Backend
- Framework: Next.js route handlers in `src/app/api/` (clients, invoices, payments, PDF, send, dashboard, auth/forgot-password, openapi)
- Language: TypeScript
- ORM: none; `@supabase/supabase-js` and `@supabase/ssr` query PostgREST directly, typed by `src/types/supabase.ts`
- Validation: Zod 4 schemas in `src/lib/validations/`; OpenAPI generated from Zod (`@asteasolutions/zod-to-openapi`, served at `/api/openapi`)
- Other libraries: `@react-pdf/renderer` (invoice PDF), Resend (email), `sanitize-html`, Recharts

### Database
- Type: {{DB_TYPE}}
- Provider: Supabase (PostgreSQL + Auth), Row Level Security referenced by the product README
- Access: [DB_TOOL] (the `dbhub` MCP)
- Schema source: only 6 incremental migrations exist in `supabase/migrations/`; the base schema is not in the repo, so `src/types/supabase.ts` (generated) is the structural source

### Infrastructure
- Cloud: Vercel (the code reads `VERCEL_ENV`; staging host is under `vercel.app`)
- CI/CD: GitHub Actions in the product repo (`build`, `smoke`, `regression`, `sanity` workflows, all aimed at the `qa/` suite)
- Monitoring: none found in code

## Environments

| Environment | URL | Purpose | Access |
|-------------|-----|---------|--------|
| Local | {{environments.local.web_url}} | Development (`bun dev`) | Direct |
| Staging | {{environments.staging.web_url}} | Pre-production testing, current QA target | Supabase Auth account; credentials by `.env` key name only |
| Production | https://soloq.upexgalaxy.com (declared in the product repo `.agents/project.yaml`, not verified) | Live | Not declared in this repo's `.agents/project.yaml`; no access assumed |

Environment variable names the app reads (names only, values live in `.env`): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_APP_URL`, `RESEND_API_KEY`, `QA_PRACTICE_ENABLED`, `VERCEL_ENV`. The product `.env.example` lists all of those except `VERCEL_ENV`, and does not list `QA_PRACTICE_ENABLED`; it also lists names the app code does not read (see the infra map `backend` section).

## Tools and Access

- Issue tracker: Jira, resolved via [ISSUE_TRACKER_TOOL]
- Project key: {{PROJECT_KEY}}
- Database: resolved via [DB_TOOL]
- API: resolved via [API_TOOL] (OpenAPI served by the product at `/api/openapi`)
- Docs: product-side PRD, SRS and PBI mirrors under the product repo `.context/`; no wiki found

## Access Checklist

- [x] Repository read access (product repo readable locally at the path in `backend.backend_repo`)
- [ ] Database access (MCP `dbhub` failed to connect in the discovery session; blocker, see Discovery Gaps)
- [ ] Issue tracker access (Jira host migration to the declared Atlassian site is in progress; not verified in this step)
- [ ] Staging environment reachable (not probed in this step)
- [x] CI/CD visibility (workflow files readable; run history not checked)

## Discovery Gaps

- [ ] Production: `https://soloq.upexgalaxy.com` is declared in the product `.agents/project.yaml` with the same Supabase project ref as staging and local. Unverified; ask the owner whether production shares the database before any destructive test.
- [ ] Default branch of the product repo: local checkout is on `staging`; confirm with `gh repo view`.
- [ ] Base database schema not versioned in `supabase/migrations/`. RLS was checked live on 2026-12-18 (enabled on all 11 tables); `profiles` creation goes through the `handle_new_user` function, whose trigger on `auth.users` was not read.
- [x] `dbhub` and `openapi` MCP servers: both connected and checked on 2026-12-18.
- [x] Staging and local use the same Supabase project (`czuusjchqpgvanvbdrnz`), declared in the product `.agents/project.yaml` for both, and the QA database roles connect to that project. Test data from either environment lands in the same database.
- [ ] Monitoring and error tracking: none found; confirm none exists.
- [ ] Jira epic SQ-249 holds the QA database credentials in its description and carries no `QA-Artifact` label, so a plain `bun run jira:sync-issues pull` would write it into `.context/PBI/epics/` on disk. Ask the owner to label it `QA-Artifact` (or move the values out of Jira) before the first full sync.
- [ ] Jira `Task` issues in SQ (QA sub-tasks such as SQ-243) map to the `subtask` work type with `sync: never`; they are not cached locally by design.

## API spec source

- Spec endpoint (served, generated from Zod): `https://staging-upexsoloq.vercel.app/api/openapi` (staging), 14 paths and 20 operations on 2026-12-19 (Clients including `check-email`, Invoices, Auth/forgot-password). The spec text names `/api/openapi.json` as canonical and `/api/openapi` as the legacy alias; only `/api/openapi` was fetched.
- Generator in the product repo (commit b13c2f64): `src/lib/openapi/` (registry and security schemes in `registry.ts`; paths registered in `schemas/clients.ts`, `schemas/invoices.ts` and `schemas/operations.ts` with `@asteasolutions/zod-to-openapi`), built by `src/features/api-contract/index.ts` and served by `src/app/api/openapi/route.ts`, re-exported by `src/app/api/openapi.json/route.ts`.
- Consumer here: `bun run api:sync` (reads this URL; not run in discovery) writes `api/openapi-types.ts`.
- Spot-check: the local registry at b13c2f64 and the live staging spec list the same 14 paths and 20 operations, the same security schemes (`cookieAuth` named `sb-auth-token`, `bearerAuth`), servers, tags and version 1.1.0. Every path has a route file under `src/app/api/`. The earlier drift (commit e653b586) is resolved; the deployed SHA was not read. `/api/openapi` and `/api/openapi.json` are routes not listed in the spec. Details in the `infra-context` `discovery-gaps` section.
- Business angle: `business-api-context` map still to be built with `project-context mode api` after discovery.
