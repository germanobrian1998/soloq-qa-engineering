# ATC Spec: SQ-491, rejectHistoryWithoutSession

## Contract

```typescript
@atc('SQ-491')
async rejectHistoryWithoutSession(clientId: string): Promise<[APIResponse, ClientInvoicesBody]>
```

- Component: `ClientsApi`, on an `ApiFixture` that never got a token.
- Precondition: `clientId` belongs to user A. The test proves it.
- Action: one `getClientInvoices(clientId)`.

## Fixed assertions, in order

1. `this.authToken` is null, compared as a boolean: a failed assertion must not print the token into the public report.
2. The request context holds no cookie whose name starts with `sb-` (`this.request.storageState()`).
3. Status 401.
4. Body equals `{ error: 'No autorizado' }`, so `data`, `summary` or any other key fails it. `data` is reduced to row ids, as in SQ-490.

## Test flow

1. As A: `createClientSuccessfully`.
2. Control, as A: `getClientInvoices(client.id)` answers 200 and `summary` holds its four numeric totals.
3. `const anonymousApi = new ApiFixture({ request: api.request })`.
4. `anonymousApi.clients.rejectHistoryWithoutSession(client.id)`.

## Teardown

`removeCreatedData(api)`.
