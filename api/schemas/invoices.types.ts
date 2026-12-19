import type { components, paths } from '@openapi';

export type Invoice = components['schemas']['Invoice'];
export type InvoiceItem = components['schemas']['InvoiceItem'];

type CreateInvoicePath = paths['/invoices']['post'];
export type CreateInvoiceRequest = NonNullable<CreateInvoicePath['requestBody']>['content']['application/json'];
export type CreateInvoiceResponse = CreateInvoicePath['responses']['201']['content']['application/json'];

type GetInvoicePath = paths['/invoices/{id}']['get'];
export type GetInvoiceResponse = GetInvoicePath['responses']['200']['content']['application/json'];

export interface InvoiceErrorResponse {
  error: string
  details?: unknown
}
