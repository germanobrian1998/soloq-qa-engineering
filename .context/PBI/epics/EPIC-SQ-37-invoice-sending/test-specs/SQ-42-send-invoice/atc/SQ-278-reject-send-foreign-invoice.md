# ATC Spec: SQ-278, rejectSendForForeignInvoice

## Contract

- Component: `InvoicesApi`. Signature: `rejectSendForForeignInvoice({ invoiceId, ownerToken })`.
- Precondition: the draft belongs to user A; the component holds user B's token.
- Fixed assertions, in order:
  1. 404 and body equal to `{ error: 'Factura no encontrada' }`.
  2. B's own `countEmailLogs({ created_at: gte.<getServerTime()> })`, taken before the send, is unchanged after it.
  3. `getSendState(invoiceId, ownerToken)` shows `draft` and `sent_at` null.
  4. `postSend` with a random UUID also answers 404, and both bodies are equal.
- Both sends and the log count go out as B; only the invoice row read uses `ownerToken`. As B, RLS hides the invoice and `getSendState` would throw.
- The owner's email logs are not asserted: the `email_logs` SELECT policy is `user_id = auth.uid()` and the route writes the sender's id, so a log of B's send is invisible to A and "0 logs" could never fail.

## Test flow

1. As A: create client and draft. `ownerToken` was captured in `beforeEach`.
2. Assert `config.testUserB.email` differs from `config.testUser.email`. Inside `try`: `api.auth.authenticateSuccessfully(config.testUserB)`, then `api.setAuthToken(tokens.access_token)` (the ATC sets the token on `api.auth` only).
3. Still inside `try`: call the ATC. The test adds no assertion of its own after it.
4. `finally`: `api.setAuthToken(ownerToken)`.

The draft uses a deliverable address, so a broken isolation check would really send and the failure would be unambiguous.
