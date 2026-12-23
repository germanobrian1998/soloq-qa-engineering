import type { APIResponse } from '@playwright/test';
import type {
  Client,
  ClientErrorResponse,
  CreateClientRequest,
  CreateClientResponse,
  GetClientResponse,
  UpdateClientRequest,
} from '@schemas/clients.types';
import type { TestContextOptions } from '@TestContext';

import { ApiBase } from '@api/ApiBase';
import { expect } from '@playwright/test';
import { atc, step } from '@utils/decorators';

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
