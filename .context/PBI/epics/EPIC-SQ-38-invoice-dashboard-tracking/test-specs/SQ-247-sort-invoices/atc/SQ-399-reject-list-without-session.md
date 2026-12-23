# ATC Spec: SQ-399, rejectListWithoutSession

## Contract

- Component: `InvoicesApi`. Signature: `rejectListWithoutSession(query: ListInvoicesQuery): Promise<[APIResponse, ListInvoicesBody]>`.
- Precondition: the component holds no token, or an invalid one. The test sets it; the ATC does not.
- Action: one `listInvoices(query)`.

## Fixed assertions

1. Status 401.
2. Body equal to `{ error: 'No autorizado' }`. Strict equality covers "no data": `data`, `pagination` or any other key fails it, and so does a body that is not JSON (`ApiBase` returns `{}` for one).

## Test flow

| Row | Setup | Query |
|-----|-------|-------|
| no credentials | `api.clearAuthToken()` | `sortBy=total`, `sortOrder=asc` |
| an invalid bearer token | `api.setAuthToken('invalid-token')` | `sortBy=due_date`, `sortOrder=asc` |

- The rows exercise two code paths: without a header the route builds a cookie client, with one it builds a token client.
- `{ api }` only: under `{ test }` the browser cookie would authenticate the first row.
- No data and no restore step: the fixture is built again for each test.
- `invalid-token` is a literal, not a credential.

## Limit

The route answers 401 before it reads the sort parameters, so the test does not show that they are valid. SQ-393 does not show it either: the route falls back to `created_at` on an unknown `sortBy`. Sort order belongs to SQ-371.
