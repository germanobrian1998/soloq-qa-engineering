# project-context-refresh-all

Locator: `odd/tasks/project-context-refresh-all.md` · Engram mirror: `odd/project-context-refresh-all/tasks`

## Objective

Run `/project-context refresh-all`: generate the business data, e2e and API maps (all placeholders, CREATE mode) and write the Master Test Plan into the `QA Master Test Plan` Epic description in Jira.

## Why

Discovery (phases 1-4, PR #4) produced the domain and infra maps. The three business maps are still placeholders, so every QA skill that reads them treats them as missing.

## Scope and constraints

- Branch: `docs/project-context-maps` (from `main` at fcae228).
- Sources: `../upex-soloq` at `b13c2f64` (branch staging), dbhub (staging DB, read-only), openapi MCP, domain and infra maps.
- Order is binding: data, e2e, api, test-plan. Each closes its own validation gate before the next.
- A map mode writes only its own `references/<map>.html`. Test-plan writes Jira only, after the user's approval (outward action).
- Unverified facts go under `discovery-gaps`, never in the body.
- TDD: not applicable (documentation artifacts). Checks: `bun run context:map <skill> --list`, `bun run docs:check`, `bun run instructions:check`.
- Delivery strategy: `ask-on-risk`. Generated HTML maps, forecast well over 400 lines; docs-only, depth `none`.

## Tasks

- [x] T1 data map (`business-data-context/references/business-data-map.html`). Route: delegated (mapping trigger, 4+ files). Done: 18 sections, 11 entities, 8 flows, 1 state machine, 8 triggers, 3 integrations; context:map --list, docs:check, prettier green.
- [x] T2 e2e map (`business-e2e-context/references/business-e2e-map.html`). Route: delegated. Done: 32 sections, 3 personas, 8 journeys, 4 cross-feature flows, 27 features, 34 business rules; context:map --list, docs:check, prettier green.
- [x] T3 api map (`business-api-context/references/business-api-map.html`). Route: delegated. Done: 14 sections, 9 endpoint groups, 23 operations (4 public), 4 integrations; context:map --list, docs:check, prettier green.
- [x] T4 Master Test Plan in the MTP Epic (Jira). Route: delegated draft, user approval before the Jira write. Done: SQ-250 created (QA-Artifact, reassigned to owner after @me misassigned), 24472/30000 ADF, read back via jira:sync-issues; key cached in project.yaml. Siblings missing, not linked.

## Acceptance criteria

- Each map lists its sections with today's date and no placeholder notice.
- Each map has a `discovery-gaps` section.
- Map pointers exist in `.agents/instructions/agent-project.md`.

## Progress

- 2026-12-19: branch created, feature document created. Next: T1.
- 2026-12-19: T1-T4 done. Follow-ups accepted by the user: 16 gotcha rows across the three context skills; Stripe section already said "not implemented" (no change). Gotcha review found the data map's "phone digits only" wrong (`clients_phone_format` allows `[0-9+\-\s()]`): fixed in the data map and the e2e gap. Map pointers added to `agent-project.md`.
- Review (RDD): docs-only, depth none. Next: push and PR, the user's decision.
