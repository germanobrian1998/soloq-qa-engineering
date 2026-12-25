# ATC Spec: SQ-447, listNothingForForeignClient

## Contract

```typescript
@atc('SQ-447')
async listNothingForForeignClient(
  { query, foreignClientId, foreignInvoiceId, foreignOwnerToken }: ListForeignClientArgs,
): Promise<[APIResponse, ListInvoicesBody]>
```

- Component: `InvoicesApi`, on user B's `ApiFixture`.
- Precondition: B's token is set. `foreignClientId` belongs to A and has the live draft `foreignInvoiceId`. `foreignOwnerToken` is A's token.
- Action: `listInvoices({ ...query, clientId: foreignClientId })`, then the same query with a random UUID.

## Fixed assertions, in order

1. The foreign request answers 200.
2. Its body equals `{ data: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } }`, so an extra field that names the client fails too.
3. The unknown request answers 200 and its body equals the foreign one.
4. A's draft is still live, read with A's token: the empty answer means isolation, not missing data.

## Test flow

1. Assert that the emails of user A and user B differ.
2. Create `otherApi` before the setup, so that teardown reaches it.
3. `createDraftsForTwoUsers({ api, otherApi, testKey: 'SQ447' })`.
4. Controls, with the same query: A lists `foreignClientId` and gets exactly A's draft; B lists `ownClientId` and gets B's draft `<prefix>-B`, with total 2 without a search and 1 with it. They prove that the filter returns data to the owner and to B, and that the search is applied.
5. `otherApi.invoices.listNothingForForeignClient(...)`.

## Teardown

`invoices.cleanup()` then `clients.cleanup()` on `api` and on `otherApi`, each with its own token (see the SQ-393 spec).

## Not covered

The page message "Cliente no disponible" (TC13, TC23, Deferred).
