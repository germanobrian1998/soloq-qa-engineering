import type { APIResponse } from '@playwright/test';
import type {
  CreatedInvoice,
  CreateInvoiceBody,
  CreateInvoiceRequest,
  GetInvoiceResponse,
  InvoiceWithDetails,
} from '@schemas/invoices.types';
import type { TestContextOptions } from '@TestContext';

import { ApiBase } from '@api/ApiBase';
import { expect } from '@playwright/test';
import { atc } from '@utils/decorators';

export class InvoicesApi extends ApiBase {
  private readonly createdIds: string[] = [];

  constructor(options: TestContextOptions) {
    super(options);
  }

  @atc('SQ-9031')
  async createInvoiceSuccessfully(
    payload: CreateInvoiceRequest,
  ): Promise<[APIResponse, CreatedInvoice, CreateInvoiceRequest]> {
    const [response, body] = await this.apiPOST<CreateInvoiceBody, CreateInvoiceRequest>('/invoices', payload);

    if (body.data?.id) {
      this.createdIds.push(body.data.id);
    }

    expect(response.status()).toBe(201);
    expect(body.data?.id).toBeDefined();
    expect(body.data?.client?.id).toBe(payload.clientId);
    expect(Array.isArray(body.data?.items)).toBe(true);
    expect(body.data?.items).toHaveLength(payload.items?.length ?? 0);

    return [response, body.data as CreatedInvoice, payload];
  }

  @atc('SQ-9032')
  async getInvoiceSuccessfully(id: string): Promise<[APIResponse, InvoiceWithDetails]> {
    const [response, body] = await this.apiGET<GetInvoiceResponse>(`/invoices/${id}`);

    expect(response.status()).toBe(200);
    expect(body.data?.id).toBe(id);

    return [response, body.data as InvoiceWithDetails];
  }

  async cleanup(): Promise<string[]> {
    const failures: string[] = [];
    for (const id of this.createdIds.splice(0)) {
      try {
        const [response] = await this.apiDELETE(`/invoices/${id}`);
        if (!response.ok() && response.status() !== 404) {
          failures.push(`DELETE /invoices/${id} returned ${response.status()}`);
        }
      }
      catch (error) {
        failures.push(`DELETE /invoices/${id} threw ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    return failures;
  }
}
