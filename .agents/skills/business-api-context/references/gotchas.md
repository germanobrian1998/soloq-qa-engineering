# Measured gotchas

> Loaded by `business-api-context` when reading this project's API map could mislead a competent session. Every row was measured on the date given, against the source it names. A row that stops being true moves to "No longer true" and is never deleted. Rows are proposed and applied per `agentic-qa-core/references/skill-refinement-protocol.md`.

## 1 · Reading the map

| # | Gotcha | Symptom | Fix | Measured | Verified against |
|---|---|---|---|---|---|
| 1 | The OpenAPI spec at `/api/openapi` lags the routes for `POST /invoices/{id}/send` and `POST /invoices/{id}/payments`: send documents `{success, message}` but the route returns `{data: {...}}`; payments documents no 500 and no payable-status 400 message. | A schema-derived assertion on those responses fails against the real shape. | Trust the route code for response shapes and status codes. | 2026-12-19 | code:../upex-soloq@b13c2f64 src/lib/openapi/schemas/operations.ts, src/app/api/invoices/[id]/send/route.ts |
| 2 | `POST /api/qa/session` is not in the spec and answers 404 where `QA_PRACTICE_ENABLED` is not `true` or on a production deployment. | Spec-driven discovery misses it; calls 404 on staging without the flag. | Document it separately and run it only where the flag is on. | 2026-12-19 | code:../upex-soloq@b13c2f64 src/app/api/qa/session/route.ts, src/platform/qa-access.ts |
| 3 | Forgot-password returns the same 200 for any email, including after the per-email limit is hit. | A test cannot tell sent from silently blocked. | Assert only the generic 200; test the IP limit (429) separately. | 2026-12-19 | code:../upex-soloq@b13c2f64 src/app/api/auth/forgot-password/route.ts |
| 4 | `POST /invoices/{id}/send` returns 200 even when the invoice status update fails after the email went out (only a console warning). | Response is 200 but the invoice is still `draft`. | After send, re-read the invoice and assert `status = sent`. | 2026-12-19 | code:../upex-soloq@b13c2f64 src/app/api/invoices/[id]/send/route.ts |
| 5 | A malformed invoice UUID returns 404 on GET, send and pdf, but 400 on payments and revert-payment. | One negative test per verb cannot share an expected status. | Expect 404 for GET, send, pdf and 400 for payments, revert-payment. | 2026-12-19 | code:../upex-soloq@b13c2f64 src/app/api/invoices/[id]/**/route.ts |
| 6 | Rate limiters (forgot-password, practice session) are in-memory per serverless instance and reset per instance. | The limit trips unpredictably or not at all across requests. | Do not build deterministic limit tests on a deployed environment; keep them best-effort. | 2026-12-19 | code:../upex-soloq@b13c2f64 src/app/api/auth/forgot-password/route.ts, src/features/qa-session/index.ts |

## 2 · No longer true

_(empty)_
