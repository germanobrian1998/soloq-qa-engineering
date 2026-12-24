# ATC Spec: SQ-351, listNoRowsBeyondLastPage

## Contract

```typescript
@atc('SQ-351')
async listNoRowsBeyondLastPage(
  { query, page }: ListBeyondLastPageArgs,
): Promise<[APIResponse, ListInvoicesBody]>
```

- Component: `InvoicesApi`.
- Action: `listInvoices` with `page`, or with the page after the last one when `page` is omitted (page 2 when the query has no matches).
- Page 1 is read before and after the action. When the three totals differ, the sequence repeats after a random wait (no new wait starts after 30 s), and each discarded attempt adds an `unstable-totals` annotation.

## Fixed assertions, in order

1. The status is 200. Checked on every attempt.
2. `data` equals `[]`. This and the next checks run on the final attempt.
3. Both readings of page 1 have the same `total`.
4. `totalPages` of page 1 equals `ceil(total / 20)`.
5. `pagination` equals the requested page, limit 20, and the `total` and `totalPages` of page 1.
6. The requested page is higher than `totalPages`, and at least 2.

## Test-level assertions

- Rows with no filter and with the open range: `total` is at least 1.
- Range and search row: `page` is 2, `total` is 1 and `totalPages` is 1.
- Range without invoices: `page` is 2, `total` is 0 and `totalPages` is 0.
