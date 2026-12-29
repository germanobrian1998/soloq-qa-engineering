# ATC Spec: SQ-490, rejectHistoryOfForeignClient

## Contract

```typescript
@atc('SQ-490')
async rejectHistoryOfForeignClient(foreignClientId: string): Promise<[APIResponse, ClientInvoicesBody]>
```

- Component: `ClientsApi`, on user B's `ApiFixture`.
- Precondition: B's token is set. `foreignClientId` belongs to A and has a live draft. The test proves it.
- Action: `getClientInvoices(foreignClientId)`, then `getClientInvoices(randomUUID())`.

## Fixed assertions, in order

1. The foreign request answers 404.
2. Its body equals `{ error: 'Cliente no encontrado' }`, so `data`, `summary` or any other key fails it.
3. The unknown request answers 404.
4. Its body equals the same literal, so both answers are identical.

Bodies are compared with `data` reduced to row ids, so a failure does not print rows into the public report.

## Test flow

1. Assert that the emails of user A and user B differ, as a boolean, so a failure does not print an address.
2. As A: `createClientSuccessfully`, `createInvoiceSuccessfully` for that client.
3. Control, as A: `getClientInvoices(client.id)` answers 200, the `data` ids equal `[draft.id]`, `summary` holds its four numeric totals.
4. Create `otherApi`, log in as B, `setAuthToken`.
5. `otherApi.clients.rejectHistoryOfForeignClient(client.id)`.

## Teardown

`removeCreatedData(api)`. User B creates nothing.
