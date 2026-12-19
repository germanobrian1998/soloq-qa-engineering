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
  constructor(options: TestContextOptions) {
    super(options);
  }

  @atc('SQ-9031')
  async createInvoiceSuccessfully(
    payload: CreateInvoiceRequest,
  ): Promise<[APIResponse, CreatedInvoice, CreateInvoiceRequest]> {
    const [response, body] = await this.apiPOST<CreateInvoiceBody, CreateInvoiceRequest>('/invoices', payload);

    expect(response.status()).toBe(201);
    expect(body.data?.id).toBeDefined();
    expect(body.data?.client.id).toBe(payload.clientId);
    expect(body.data?.items?.length).toBe(payload.items?.length);

    return [response, body.data as CreatedInvoice, payload];
  }

  @atc('SQ-9032')
  async getInvoiceSuccessfully(id: string): Promise<[APIResponse, InvoiceWithDetails]> {
    const [response, body] = await this.apiGET<GetInvoiceResponse>(`/invoices/${id}`);

    expect(response.status()).toBe(200);
    expect(body.data?.id).toBe(id);

    return [response, body.data as InvoiceWithDetails];
  }

  async deleteInvoice(id: string): Promise<APIResponse> {
    const [response] = await this.apiDELETE(`/invoices/${id}`);
    return response;
  }
}
