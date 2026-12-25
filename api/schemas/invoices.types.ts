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

// The OpenAPI query omits `clientId` although the route filters by it.
export type ListInvoicesQuery = NonNullable<paths['/invoices']['get']['parameters']['query']> & { clientId?: string };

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

// Hand-written: the OpenAPI spec declares `{ success, message }` for this route, which it does not return.
export interface SendInvoiceBody extends Partial<InvoiceErrorResponse> {
  data?: {
    id: string
    invoice_number: string
    status: string
    sent_at: string | null
    email_message_id?: string
  }
  code?: string
}

export type SendInvoicePayload = Record<string, never>;

export interface InvoiceRow {
  status: string
  sent_at: string | null
  deleted_at: string | null
}

export interface EmailLogRow {
  id: string
  status: string
  recipient_email: string
  resend_message_id: string | null
  attachment_name: string | null
  attachment_size_bytes: number | null
  error_message: string | null
}

export interface InvoiceEventRow {
  id: string
  event_type: string
}
