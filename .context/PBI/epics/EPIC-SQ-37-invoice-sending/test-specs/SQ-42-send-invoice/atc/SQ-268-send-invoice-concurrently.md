# ATC Spec: SQ-268, sendInvoiceConcurrently

## Contract

- Component: `InvoicesApi`. Signature: `sendInvoiceConcurrently(invoiceId: string)`.
- Precondition: sendable draft, deliverable recipient, owner token set.
- Action: `Promise.all([this.postSend(invoiceId), this.postSend(invoiceId)])`, no await between them.
- Returns: `SendResult[]`, both `[response, body, payload]` tuples.

## Fixed assertions

1. Exactly one status is 200 and the other is 409 or 400. Either request may win, so never assert by position.
2. A 409 loser has `code` `ALREADY_SENT`; a 400 loser carries the non-draft message.
3. `getSendState`: status `sent`, exactly 1 email log with status `sent`, exactly 1 `sent` event.

## Timing note

The route reads the invoice, renders the PDF, then claims with `update ... where status = 'draft'`. A request that reads after the claim returns 400, not 409. Owner decision 2026-12-22 (observed [200, 400] on staging): both are accepted, since AC7.2 only requires a non-success answer. One email and one sent event stay mandatory. No retry, no sleep.
