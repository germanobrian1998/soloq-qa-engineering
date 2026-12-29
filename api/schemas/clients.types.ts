import type { components, paths } from '@openapi';
import type { ListedInvoice } from '@schemas/invoices.types';

export type Client = components['schemas']['Client'];
export type ListClientsResponse = components['schemas']['ListClientsResponse'];

type CreateClientPath = paths['/clients']['post'];
export type CreateClientRequest = NonNullable<CreateClientPath['requestBody']>['content']['application/json'];
export type CreateClientResponse = CreateClientPath['responses']['201']['content']['application/json'];

type GetClientPath = paths['/clients/{id}']['get'];
export type GetClientResponse = GetClientPath['responses']['200']['content']['application/json'];

type UpdateClientPath = paths['/clients/{id}']['put'];
export type UpdateClientRequest = NonNullable<UpdateClientPath['requestBody']>['content']['application/json'];

export interface ClientErrorResponse {
  error: string
  details?: unknown
}

export interface InvoiceHistorySummary {
  totalInvoiced: number
  totalPaid: number
  totalPending: number
  totalOverdue: number
}

// Hand-written: the OpenAPI spec declares `{ invoices, total }`, which the route does not return.
export interface ClientInvoicesBody extends Partial<ClientErrorResponse> {
  data?: ListedInvoice[]
  summary?: InvoiceHistorySummary
}
