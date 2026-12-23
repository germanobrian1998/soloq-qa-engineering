import type { components, paths } from '@openapi';

export type Invoice = components['schemas']['Invoice'];
export type InvoiceItem = components['schemas']['InvoiceItem'];
export type InvoiceWithDetails = components['schemas']['InvoiceWithDetails'];
export type RecordPaymentRequest = components['schemas']['RecordPaymentRequest'];

type CreateInvoicePath = paths['/invoices']['post'];
export type CreateInvoiceRequest = NonNullable<CreateInvoicePath['requestBody']>['content']['application/json'];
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
