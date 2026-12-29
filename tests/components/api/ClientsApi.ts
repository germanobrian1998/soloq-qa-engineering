import type { APIResponse } from '@playwright/test';
import type {
  Client,
  ClientErrorResponse,
  ClientInvoicesBody,
  CreateClientRequest,
  CreateClientResponse,
  GetClientResponse,
  UpdateClientRequest,
} from '@schemas/clients.types';
import type { TestContextOptions } from '@TestContext';

import { randomUUID } from 'node:crypto';

import { ApiBase } from '@api/ApiBase';
import { expect } from '@playwright/test';
import { atc, step } from '@utils/decorators';
import { withholdForeignRows } from '@utils/foreignRows';

// A failed assertion prints what it compares into the public report, so invoices are compared by row id.
function withRowIds(body: ClientInvoicesBody) {
  return { ...body, data: body.data && body.data.map(invoice => invoice.id) };
}

export class ClientsApi extends ApiBase {
  private readonly createdIds: string[] = [];

  constructor(options: TestContextOptions) {
    super(options);
  }

  @step
  async deleteClient(id: string): Promise<[APIResponse, Partial<ClientErrorResponse>]> {
    return this.apiDELETE<Partial<ClientErrorResponse>>(`/clients/${id}`);
  }

  @step
  async updateClient(
    { id, payload }: { id: string, payload: UpdateClientRequest },
  ): Promise<[APIResponse, GetClientResponse, UpdateClientRequest]> {
    return this.apiPUT<GetClientResponse, UpdateClientRequest>(`/clients/${id}`, payload);
  }

  @step
  async getClientInvoices(clientId: string): Promise<[APIResponse, ClientInvoicesBody]> {
    return this.apiGET<ClientInvoicesBody>(`/clients/${clientId}/invoices`, {
      toAttachment: body => ({ ...body, data: body.data && withholdForeignRows(body.data, this.authToken) }),
    });
  }

  @atc('SQ-9021')
  async createClientSuccessfully(
    payload: CreateClientRequest,
  ): Promise<[APIResponse, Client, CreateClientRequest]> {
    const [response, body] = await this.apiPOST<CreateClientResponse, CreateClientRequest>('/clients', payload);

    if (body.data?.id) {
      this.createdIds.push(body.data.id);
    }

    expect(response.status()).toBe(201);
    expect(body.data?.id).toBeDefined();
    expect(body.data?.email).toBe(payload.email);

    return [response, body.data as Client, payload];
  }

  @atc('SQ-9022')
  async getClientSuccessfully(id: string): Promise<[APIResponse, Client]> {
    const [response, body] = await this.apiGET<GetClientResponse>(`/clients/${id}`);

    expect(response.status()).toBe(200);
    expect(body.data?.id).toBe(id);

    return [response, body.data as Client];
  }

  @atc('SQ-490')
  async rejectHistoryOfForeignClient(foreignClientId: string): Promise<[APIResponse, ClientInvoicesBody]> {
    const [response, body] = await this.getClientInvoices(foreignClientId);
    const [unknownResponse, unknownBody] = await this.getClientInvoices(randomUUID());

    expect(response.status()).toBe(404);
    expect(withRowIds(body)).toEqual({ error: 'Cliente no encontrado' });
    expect(unknownResponse.status()).toBe(404);
    expect(withRowIds(unknownBody)).toEqual({ error: 'Cliente no encontrado' });

    return [response, body];
  }

  @atc('SQ-491')
  async rejectHistoryWithoutSession(clientId: string): Promise<[APIResponse, ClientInvoicesBody]> {
    // Compared as a boolean: a failed assertion would print the token into the public report.
    expect(this.authToken === null, 'the anonymous fixture holds no token').toBe(true);
    const { cookies } = await this.request.storageState();
    expect(cookies.map(cookie => cookie.name).filter(name => name.startsWith('sb-'))).toEqual([]);

    const [response, body] = await this.getClientInvoices(clientId);

    expect(response.status()).toBe(401);
    expect(withRowIds(body)).toEqual({ error: 'No autorizado' });

    return [response, body];
  }

  async cleanup(): Promise<string[]> {
    const failures: string[] = [];
    for (const id of this.createdIds.splice(0)) {
      try {
        const [response] = await this.apiDELETE(`/clients/${id}`);
        if (!response.ok() && response.status() !== 404) {
          failures.push(`DELETE /clients/${id} returned ${response.status()}`);
        }
      }
      catch (error) {
        failures.push(`DELETE /clients/${id} threw ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    return failures;
  }
}
