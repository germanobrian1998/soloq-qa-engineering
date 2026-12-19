# Measured Gotchas

> Loaded by: `business-e2e-context`, when reading this project's e2e map could mislead a competent session. Every row was measured on the date given against the source it names. Rows that stop being true move to §"No longer true"; they are never deleted. Proposed and applied per `agentic-qa-core/references/skill-refinement-protocol.md`.

## 1 · Reading the map

| # | Gotcha | Symptom | Fix | Measured | Verified against |
|---|---|---|---|---|---|
| 1 | Onboarding is enforced only on the email confirmation callback; password login goes straight to `/dashboard` (or the safe `redirect` param). | A test expects a redirect to `/onboarding` after a password login of an incomplete profile. | Reach onboarding through the confirmation callback flow, not through password login. | 2026-12-19 | code:../upex-soloq@b13c2f64 src/app/auth/callback/route.ts, src/platform/utils/safe-redirect.ts |
| 2 | Derived overdue is computed in the UI (invoice list and detail) and the dashboard summary from status plus due date. | An overdue badge or count does not appear for an invoice that is not `sent`, or has no past due date. | An overdue test needs a `sent` invoice with a due date in the past. | 2026-12-19 | code:../upex-soloq@b13c2f64 src/lib/utils/overdue.ts, src/lib/utils/dashboard-summary.ts, src/app/(app)/invoices/page.tsx |
| 3 | `data-testid="active-clients-card"` is the "Total Facturas" card on the dashboard, not a clients card. | A test reads client counts from that locator and gets invoice totals. | Use it for the invoice count and find another locator for clients. | 2026-12-19 | code:../upex-soloq@b13c2f64 src/app/(app)/dashboard/page.tsx |
| 4 | `/api-docu` is a 404 in production; `/qa`, practice sessions and the login practice button need `QA_PRACTICE_ENABLED=true` and a non-production deployment. | These pages 404 or the button is missing on production or when the flag is unset. | Run those flows only against a non-production deployment with the flag set. | 2026-12-19 | code:../upex-soloq@b13c2f64 src/app/(minimal)/api-docu/page.tsx, src/platform/qa-access.ts |
| 5 | Invoice create navigates to `/invoices`, not to the new invoice detail; in the list, a draft row opens `/edit` and a non-draft row opens the detail. | A test waits for `/invoices/<id>` after creating or clicking a draft and times out. | Assert the list URL after create; expect `/edit` for drafts and the detail for other statuses. | 2026-12-19 | code:../upex-soloq@b13c2f64 src/app/(app)/invoices/create/page.tsx (router.push after create), src/app/(app)/invoices/page.tsx (invoice number Link href) |

## 2 · No longer true

_(empty)_
