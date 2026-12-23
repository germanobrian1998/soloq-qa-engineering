import type { components, paths } from '@openapi';

export type Invoice = components['schemas']['Invoice'];
export type InvoiceItem = components['schemas']['InvoiceItem'];
export type InvoiceWithDetails = components['schemas']['InvoiceWithDetails'];
export type RecordPaymentRequest = components['schemas']['RecordPaymentRequest'];

type CreateInvoicePath = paths['/invoices']['post'];
// The OpenAPI request omits `invoiceNumber` although the route accepts it.
export type CreateInvoiceRequest = NonNullable<CreateInvoicePath['requestBody']>['content']['application/json'] & {
  invoiceNumber?: string
};
export type CreateInvoiceResponse = CreateInvoicePath['responses']['201']['content']['application/json'];

type GetInvoicePath = paths['/invoices/{id}']['get'];
export type GetInvoiceResponse = GetInvoicePath['responses']['200']['content']['application/json'];

export interface InvoiceErrorResponse {
  error: string
  details?: unknown
}

// The OpenAPI create response omits `items` although the route returns them: drop these once the spec is fixed.
export type CreatedInvoice = NonNullable<CreateInvoiceResponse['data']> & { items?: InvoiceItem[] };
export interface CreateInvoiceBody extends Partial<InvoiceErrorResponse> {
  data?: CreatedInvoice
}

// The OpenAPI query omits the sort parameters although the route reads them.
export type ListInvoicesQuery = NonNullable<paths['/invoices']['get']['parameters']['query']> & {
  sortBy: 'created_at' | 'updated_at' | 'issue_date' | 'due_date' | 'total' | 'invoice_number' | 'status' | 'urgency'
  sortOrder: 'asc' | 'desc'
};

// The OpenAPI invoice omits `user_id` although the list returns it.
export type ListedInvoice = Invoice & { user_id: string };

// Hand-written: the OpenAPI spec declares `{ invoices, total, page, totalPages }`, which the route does not return.
export interface ListInvoicesBody extends Partial<InvoiceErrorResponse> {
  data?: ListedInvoice[]
  pagination?: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}
