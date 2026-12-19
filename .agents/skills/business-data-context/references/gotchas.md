# Measured Gotchas

> Loaded by `business-data-context` when reading this project's data map could mislead a competent session. Every row was measured on the date given, against the source it names. A row that stops being true moves to "No longer true" and is never deleted. Rows are proposed and applied per `agentic-qa-core/references/skill-refinement-protocol.md`.

## 1 · Reading the map

| # | Gotcha | Symptom | Fix | Measured | Verified against |
|---|---|---|---|---|---|
| 1 | Overdue is mostly derived: a `sent` invoice with a past due date. The stored `overdue` status is written only by revert-payment on a past-due invoice (or by seeded data). | A test seeds or expects `status = 'overdue'` in the DB and finds `sent`, or the reverse. | Accept both forms: stored `overdue`, or `sent` plus `due_date` in the past. | 2026-12-19 | code:../upex-soloq@b13c2f64 src/app/api/invoices/[id]/revert-payment/route.ts, src/lib/utils/overdue.ts |
| 2 | Invoice status `cancelled` and event types `created`, `viewed`, `reminder_sent` exist in the enums but no API route writes them. | A test waits for or asserts a cancelled invoice or one of those events and it never appears. | Never assert on them; only `sent`, `paid` and `updated` events are written by the routes. | 2026-12-19 | code:../upex-soloq@b13c2f64 src/app/api/invoices/**/route.ts (event_type writers) |
| 3 | Recording a payment marks the invoice paid for any positive amount; `amount_received` is never compared with the invoice total. | A partial or oversized payment still flips the invoice to `paid`. | Do not expect a partial-payment state or an overpayment rejection; only `amount_received > 0` is validated. | 2026-12-19 | code:../upex-soloq@b13c2f64 src/app/api/invoices/[id]/payments/route.ts |
| 4 | Pro plan, Stripe and reminders have schema columns, tables and generated types but no implementation in the API. | The map lists them as entities or integrations and a test looks for behavior. | Treat as not implemented; do not plan tests that depend on them. | 2026-12-19 | code:../upex-soloq@b13c2f64 src/types/supabase.ts, src/lib/types.ts; no Stripe or reminder code under src/app/api |
| 5 | Revert-payment logs its event as type `updated` (the enum has no reverted value), flagged by `metadata.action = 'payment_reverted'`. | An assertion on an event type `reverted` fails. | Assert `event_type = 'updated'` and the `payment_reverted` metadata action. | 2026-12-19 | code:../upex-soloq@b13c2f64 src/app/api/invoices/[id]/revert-payment/route.ts |

## 2 · No longer true

_(empty)_
