import type { APIResponse } from '@playwright/test';
import type {
  CreatedInvoice,
  CreateInvoiceBody,
  CreateInvoiceRequest,
  EmailLogRow,
  GetInvoiceResponse,
  InvoiceErrorResponse,
  InvoiceEventRow,
  InvoiceRow,
  InvoiceWithDetails,
  ListInvoicesBody,
  ListInvoicesQuery,
  RecordPaymentRequest,
  SendInvoiceBody,
  SendInvoicePayload,
} from '@schemas/invoices.types';
import type { TestContextOptions } from '@TestContext';

import { randomInt, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

import { ApiBase } from '@api/ApiBase';
import { expect, test } from '@playwright/test';
import { atc, step } from '@utils/decorators';
import { withholdForeignRows } from '@utils/foreignRows';

export type SendResult = [APIResponse, SendInvoiceBody, SendInvoicePayload];

export interface InvoiceResidue {
  id: string
  reason: string
}

export interface InvoiceSendState {
  invoice: InvoiceRow
  emailLogs: EmailLogRow[]
  events: InvoiceEventRow[]
}

export interface ListOwnInvoicesArgs {
  query: ListInvoicesQuery
  ownerId: string
  ownInvoiceId: string
  foreignInvoiceId: string
  foreignOwnerToken: string
}

export interface ListForeignClientArgs {
  query: Pick<ListInvoicesQuery, 'search'>
  foreignClientId: string
  foreignInvoiceId: string
  foreignOwnerToken: string
}

export interface ListBeyondLastPageArgs {
  query: Omit<ListInvoicesQuery, 'page' | 'limit'>
  page?: number
}

export interface ListInOrderArgs {
  query: Omit<ListInvoicesQuery, 'page' | 'limit'>
  limit: number
  expectedIds: string[]
}

interface RestRequestOptions {
  method?: 'GET' | 'PATCH'
  params: Record<string, string>
  data?: Record<string, string>
  prefer?: string
  authToken?: string | null
}

const DEFAULT_PAGE_SIZE = 20;
const STABLE_READ_LIMIT_MS = 30_000;
const MAX_PAGE_SIZE = 50;

// A failed assertion prints what it compares into the public report, so a list answer is compared by row id.
function withRowIds(body: ListInvoicesBody) {
  return { ...body, data: body.data?.map(invoice => invoice.id) };
}

export class InvoicesApi extends ApiBase {
  private readonly createdIds: string[] = [];

  constructor(options: TestContextOptions) {
    super(options);
  }

  @step
  async postSend(invoiceId: string): Promise<SendResult> {
    return this.apiPOST<SendInvoiceBody, SendInvoicePayload>(`/invoices/${invoiceId}/send`, {});
  }

  @step
  async recordPayment(
    { invoiceId, amount }: { invoiceId: string, amount: number },
  ): Promise<[APIResponse, Partial<InvoiceErrorResponse>, RecordPaymentRequest]> {
    return this.apiPOST<Partial<InvoiceErrorResponse>, RecordPaymentRequest>(
      `/invoices/${invoiceId}/payments`,
      { amount_received: amount, payment_method: 'cash', payment_date: new Date().toISOString().slice(0, 10) },
    );
  }

  // Throws on an invisible invoice: under RLS empty lists would make "no rows" assertions pass vacuously.
  @step
  async getSendState(invoiceId: string, authToken = this.authToken): Promise<InvoiceSendState> {
    const [invoices, emailLogs, events] = await Promise.all([
      this.restSelect<InvoiceRow>(
        'invoices',
        { params: { id: `eq.${invoiceId}`, select: 'status,sent_at,deleted_at' }, authToken },
      ),
      this.restSelect<EmailLogRow>('email_logs', {
        params: {
          invoice_id: `eq.${invoiceId}`,
          select: 'id,status,recipient_email,resend_message_id,attachment_name,attachment_size_bytes,error_message',
        },
        authToken,
      }),
      this.restSelect<InvoiceEventRow>(
        'invoice_events',
        { params: { invoice_id: `eq.${invoiceId}`, select: 'id,event_type' }, authToken },
      ),
    ]);

    if (invoices.length !== 1) {
      throw new Error(`Invoice ${invoiceId} is not visible to the reading user`);
    }
    return { invoice: invoices[0], emailLogs, events };
  }

  @step
  async countEmailLogs(filter: Record<string, string>): Promise<number> {
    const response = await this.restRequest('email_logs', {
      prefer: 'count=exact',
      params: { ...filter, select: 'id', limit: '1' },
    });
    const total = response.headers()['content-range']?.split('/')[1];
    if (!response.ok() || total === undefined || total === '*') {
      throw new Error(`Counting email_logs failed with status ${response.status()}`);
    }
    return Number(total);
  }

  @step
  async getServerTime(): Promise<string> {
    const response = await this.restRequest('email_logs', { params: { select: 'id', limit: '1' } });
    const date = response.headers().date;
    if (!response.ok() || !date) {
      throw new Error(`Reading the server time failed with status ${response.status()}`);
    }
    return new Date(date).toISOString();
  }

  // PostgREST on purpose: no product route soft-deletes an invoice (DELETE /invoices/{id} is a hard delete).
  @step
  async softDeleteInvoiceRecord(invoiceId: string): Promise<number> {
    const response = await this.restRequest('invoices', {
      method: 'PATCH',
      prefer: 'return=headers-only,count=exact',
      params: { id: `eq.${invoiceId}` },
      data: { deleted_at: new Date().toISOString() },
    });
    const total = response.headers()['content-range']?.split('/')[1];
    if (!response.ok() || total === undefined || total === '*') {
      throw new Error(`Soft delete of invoice ${invoiceId} failed with status ${response.status()}`);
    }
    return Number(total);
  }

  @step
  async listInvoices(query: ListInvoicesQuery): Promise<[APIResponse, ListInvoicesBody]> {
    const params = Object.fromEntries(
      Object.entries(query)
        .filter(([, value]) => value !== undefined)
        .map(([name, value]) => [name, String(value)]),
    );
    return this.apiGET<ListInvoicesBody>('/invoices', {
      params,
      toAttachment: body => ({ ...body, data: body.data && withholdForeignRows(body.data, this.authToken) }),
    });
  }

  @step
  async listEveryInvoicePage(query: ListInvoicesQuery): Promise<[APIResponse, ListInvoicesBody][]> {
    const pages = [await this.listInvoices({ ...query, page: 1, limit: MAX_PAGE_SIZE })];
    const totalPages = pages[0][1].pagination?.totalPages ?? 1;
    for (let page = 2; page <= totalPages; page++) {
      pages.push(await this.listInvoices({ ...query, page, limit: MAX_PAGE_SIZE }));
    }
    return pages;
  }

  @step
  async readPagination(query: ListInvoicesQuery): Promise<NonNullable<ListInvoicesBody['pagination']>> {
    const [response, body] = await this.listInvoices(query);
    if (!response.ok() || !body.pagination) {
      throw new Error(`Reading the invoice list totals failed with status ${response.status()}`);
    }
    return body.pagination;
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

  @atc('SQ-258')
  async sendInvoiceSuccessfully(
    { invoiceId, invoiceNumber, recipientEmail }: { invoiceId: string, invoiceNumber: string, recipientEmail: string },
  ): Promise<SendResult> {
    const [response, body, payload] = await this.postSend(invoiceId);

    expect(response.status()).toBe(200);
    expect(body.data?.status).toBe('sent');
    expect(body.data?.sent_at).toBeTruthy();
    expect(body.data?.email_message_id).toBeTruthy();

    const state = await this.getSendState(invoiceId);
    expect(state.invoice.status).toBe('sent');
    expect(Date.parse(state.invoice.sent_at ?? '')).toBe(Date.parse(body.data?.sent_at ?? ''));
    expect(state.emailLogs).toHaveLength(1);
    expect(state.emailLogs[0]).toMatchObject({
      status: 'sent',
      recipient_email: recipientEmail,
      resend_message_id: body.data?.email_message_id,
      attachment_name: `Invoice-${invoiceNumber}.pdf`,
    });
    expect(state.emailLogs[0].attachment_size_bytes).toBeGreaterThan(0);
    expect(state.events.filter(event => event.event_type === 'sent')).toHaveLength(1);

    return [response, body, payload];
  }

  @atc('SQ-268')
  async sendInvoiceConcurrently(invoiceId: string): Promise<SendResult[]> {
    const results = await Promise.all([this.postSend(invoiceId), this.postSend(invoiceId)]);

    const [winner, loser] = [...results].sort(([a], [b]) => a.status() - b.status());
    expect(winner[0].status()).toBe(200);
    expect(`${loser[0].status()}:${loser[1].code ?? ''}:${loser[1].error}`)
      .toMatch(/^(?:409:ALREADY_SENT:|400:[^:]*:Solo se pueden enviar facturas en borrador\. Estado actual: (?!draft)\w+)/);

    const state = await this.getSendState(invoiceId);
    expect(state.invoice.status).toBe('sent');
    expect(state.emailLogs.map(log => log.status)).toEqual(['sent']);
    expect(state.events.filter(event => event.event_type === 'sent')).toHaveLength(1);

    return results;
  }

  @atc('SQ-269')
  async rejectSendForNonDraftInvoice(
    { invoiceId, status }: { invoiceId: string, status: 'sent' | 'paid' },
  ): Promise<SendResult> {
    const before = await this.getSendState(invoiceId);
    expect(before.invoice.status).toBe(status);
    expect(before.emailLogs.map(log => log.status)).toEqual(['sent']);

    const [response, body, payload] = await this.postSend(invoiceId);

    expect(response.status()).toBe(400);
    expect(body.error).toContain(`Solo se pueden enviar facturas en borrador. Estado actual: ${status}`);

    const after = await this.getSendState(invoiceId);
    expect(after.invoice.status).toBe(status);
    expect(after.invoice.sent_at).toBe(before.invoice.sent_at);
    expect(after.emailLogs.map(log => log.id).sort()).toEqual(before.emailLogs.map(log => log.id).sort());
    expect(after.events.map(event => event.id).sort()).toEqual(before.events.map(event => event.id).sort());

    return [response, body, payload];
  }

  @atc('SQ-272')
  async rejectSendForDeletedClient(invoiceId: string): Promise<SendResult> {
    const [response, body, payload] = await this.postSend(invoiceId);

    expect(response.status()).toBe(400);
    expect(body.code).toBe('CLIENT_DELETED');

    const state = await this.getSendState(invoiceId);
    expect(state.invoice.status).toBe('draft');
    expect(state.invoice.sent_at).toBeNull();
    expect(state.emailLogs).toHaveLength(0);

    return [response, body, payload];
  }

  @atc('SQ-277')
  async rejectSendForUnavailableInvoice(invoiceId: string): Promise<SendResult> {
    const scope = { created_at: `gte.${await this.getServerTime()}` };
    const logsBefore = await this.countEmailLogs(scope);

    const [response, body, payload] = await this.postSend(invoiceId);

    expect(response.status()).toBe(404);
    expect(body.error).toBe('Factura no encontrada');
    expect(await this.countEmailLogs(scope)).toBe(logsBefore);

    return [response, body, payload];
  }

  @atc('SQ-278')
  async rejectSendForForeignInvoice(
    { invoiceId, ownerToken }: { invoiceId: string, ownerToken: string },
  ): Promise<SendResult> {
    // Counted as the caller: the route logs a send under the sender's id, which RLS hides from the owner.
    const scope = { created_at: `gte.${await this.getServerTime()}` };
    const logsBefore = await this.countEmailLogs(scope);

    const [response, body, payload] = await this.postSend(invoiceId);

    expect(response.status()).toBe(404);
    expect(body).toEqual({ error: 'Factura no encontrada' });
    expect(await this.countEmailLogs(scope)).toBe(logsBefore);

    const state = await this.getSendState(invoiceId, ownerToken);
    expect(state.invoice.status).toBe('draft');
    expect(state.invoice.sent_at).toBeNull();

    const [unknownResponse, unknownBody] = await this.postSend(randomUUID());
    expect(unknownResponse.status()).toBe(404);
    expect(body).toEqual(unknownBody);

    return [response, body, payload];
  }

  @atc('SQ-279')
  async rejectSendWithoutSession(
    { invoiceId, ownerToken }: { invoiceId: string, ownerToken: string },
  ): Promise<SendResult> {
    const [response, body, payload] = await this.postSend(invoiceId);

    expect(response.status()).toBe(401);
    expect(body.error).toBe('No autorizado');

    const state = await this.getSendState(invoiceId, ownerToken);
    expect(state.invoice.status).toBe('draft');
    expect(state.invoice.sent_at).toBeNull();
    expect(state.emailLogs).toHaveLength(0);

    return [response, body, payload];
  }

  @atc('SQ-281')
  async failSendWhenProviderRejects(invoiceId: string): Promise<SendResult> {
    const [response, body, payload] = await this.postSend(invoiceId);

    expect(response.status()).toBe(500);
    expect(body.code).toBe('EMAIL_SEND_FAILED');
    expect(body.error).toBeTruthy();

    const state = await this.getSendState(invoiceId);
    expect(state.invoice.status).toBe('draft');
    expect(state.invoice.sent_at).toBeNull();
    expect(state.emailLogs.map(log => log.status)).toEqual(['failed']);
    expect(state.emailLogs[0].error_message).toBeTruthy();
    expect(body.error).toBe(state.emailLogs[0].error_message);
    expect(state.events.filter(event => event.event_type === 'sent')).toHaveLength(0);

    return [response, body, payload];
  }

  @atc('SQ-282')
  async resendInvoiceAfterFailureSuccessfully(
    { invoiceId, recipientEmail }: { invoiceId: string, recipientEmail: string },
  ): Promise<SendResult> {
    const [response, body, payload] = await this.postSend(invoiceId);

    expect(response.status()).toBe(200);
    expect(body.data?.status).toBe('sent');

    const state = await this.getSendState(invoiceId);
    expect(state.invoice.status).toBe('sent');
    expect(state.invoice.sent_at).toBeTruthy();
    expect(state.emailLogs.map(log => log.status).sort()).toEqual(['failed', 'sent']);
    expect(state.emailLogs.find(log => log.status === 'sent')?.recipient_email).toBe(recipientEmail);
    expect(state.events.filter(event => event.event_type === 'sent')).toHaveLength(1);

    return [response, body, payload];
  }

  @atc('SQ-399')
  async rejectListWithoutSession(query: ListInvoicesQuery): Promise<[APIResponse, ListInvoicesBody]> {
    const [response, body] = await this.listInvoices(query);

    expect(response.status()).toBe(401);
    expect(withRowIds(body)).toEqual({ error: 'No autorizado' });

    return [response, body];
  }

  @atc('SQ-393')
  async listOwnInvoicesOnly(
    { query, ownerId, ownInvoiceId, foreignInvoiceId, foreignOwnerToken }: ListOwnInvoicesArgs,
  ): Promise<[APIResponse, ListInvoicesBody][]> {
    const pages = await this.listEveryInvoicePage(query);
    for (const [response] of pages) {
      expect(response.status()).toBe(200);
    }

    const invoices = pages.flatMap(([, body]) => body.data ?? []);
    const ids = new Set(invoices.map(invoice => invoice.id));

    expect([...ids]).not.toContain(foreignInvoiceId);
    expect(invoices.filter(invoice => invoice.user_id !== ownerId).map(invoice => invoice.id)).toEqual([]);

    for (const [, body] of pages) {
      expect(body.pagination?.total).toBe(ids.size);
    }
    expect([...ids]).toContain(ownInvoiceId);

    const search = query.search ?? '';
    for (const invoice of invoices) {
      expect(invoice.invoice_number).toContain(search);
    }

    const foreign = await this.getSendState(foreignInvoiceId, foreignOwnerToken);
    expect(foreign.invoice.status).toBe('draft');
    expect(foreign.invoice.deleted_at).toBeNull();

    return pages;
  }

  @atc('SQ-447')
  async listNothingForForeignClient(
    { query, foreignClientId, foreignInvoiceId, foreignOwnerToken }: ListForeignClientArgs,
  ): Promise<[APIResponse, ListInvoicesBody]> {
    const [response, body] = await this.listInvoices({ ...query, clientId: foreignClientId });

    expect(response.status()).toBe(200);
    expect(withRowIds(body)).toEqual({
      data: [],
      pagination: { page: 1, limit: DEFAULT_PAGE_SIZE, total: 0, totalPages: 0 },
    });

    const [unknownResponse, unknownBody] = await this.listInvoices({ ...query, clientId: randomUUID() });
    expect(unknownResponse.status()).toBe(200);
    expect(withRowIds(unknownBody)).toEqual(withRowIds(body));

    const foreign = await this.getSendState(foreignInvoiceId, foreignOwnerToken);
    expect(foreign.invoice.status).toBe('draft');
    expect(foreign.invoice.deleted_at).toBeNull();

    return [response, body];
  }

  // The query must select exactly the invoices of expectedIds, which come in the expected order.
  @atc('SQ-371')
  async listWholeSetInOrder(
    { query, limit, expectedIds }: ListInOrderArgs,
  ): Promise<[APIResponse, ListInvoicesBody][]> {
    if (expectedIds.length === 0) {
      throw new Error('expectedIds is empty: the ATC would pass without a request');
    }
    const total = expectedIds.length;
    const totalPages = Math.ceil(total / limit);
    const pages: [APIResponse, ListInvoicesBody][] = [];

    for (let page = 1; page <= totalPages; page++) {
      const [response, body] = await this.listInvoices({ ...query, page, limit });

      expect(response.status()).toBe(200);
      expect(body.data?.map(invoice => invoice.id)).toEqual(expectedIds.slice((page - 1) * limit, page * limit));
      expect(body.pagination).toEqual({ page, limit, total, totalPages });

      pages.push([response, body]);
    }

    return pages;
  }

  // Other pipelines write as the same user, so the readings repeat, for up to STABLE_READ_LIMIT_MS, until the totals agree.
  @atc('SQ-351')
  async listNoRowsBeyondLastPage(
    { query, page }: ListBeyondLastPageArgs,
  ): Promise<[APIResponse, ListInvoicesBody]> {
    const firstPage = { ...query, page: 1, limit: DEFAULT_PAGE_SIZE };

    const deadline = Date.now() + STABLE_READ_LIMIT_MS;

    for (;;) {
      const before = await this.readPagination(firstPage);
      const requestedPage = page ?? Math.max(before.totalPages, 1) + 1;
      const [response, body] = await this.listInvoices({ ...firstPage, page: requestedPage });

      expect(response.status()).toBe(200);

      const after = await this.readPagination(firstPage);
      const isStable = before.total === after.total && body.pagination?.total === before.total;
      if (!isStable && Date.now() < deadline) {
        test.info().annotations.push({
          type: 'unstable-totals',
          description: `page 1: ${before.total}, page ${requestedPage}: ${body.pagination?.total}, page 1 again: ${after.total}`,
        });
        await delay(randomInt(100, 1500));
        continue;
      }

      expect(withRowIds(body).data).toEqual([]);
      expect(after.total).toBe(before.total);
      expect(before.totalPages).toBe(Math.ceil(before.total / DEFAULT_PAGE_SIZE));
      expect(body.pagination).toEqual({
        page: requestedPage,
        limit: DEFAULT_PAGE_SIZE,
        total: before.total,
        totalPages: before.totalPages,
      });
      expect(requestedPage).toBeGreaterThan(Math.max(before.totalPages, 1));

      return [response, body];
    }
  }

  async keepUndeletableAsResidue(): Promise<InvoiceResidue[]> {
    const residue: InvoiceResidue[] = [];
    for (const id of [...this.createdIds]) {
      try {
        const [invoice] = await this.restSelect<Pick<InvoiceRow, 'status' | 'deleted_at'>>(
          'invoices',
          { params: { id: `eq.${id}`, select: 'status,deleted_at' }, authToken: this.authToken },
        );
        if (invoice && (invoice.deleted_at || invoice.status !== 'draft')) {
          this.createdIds.splice(this.createdIds.indexOf(id), 1);
          residue.push({
            id,
            reason: invoice.deleted_at ? 'stays as a soft-deleted row' : 'cannot be deleted once sent',
          });
        }
      }
      catch {
        // An unread id stays listed, so cleanup() still tries it and reports the refusal.
      }
    }
    return residue;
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

  private async restRequest(table: string, options: RestRequestOptions): Promise<APIResponse> {
    const { method = 'GET', authToken = this.authToken, prefer, params, data } = options;
    if (!authToken) {
      throw new Error('Calling PostgREST requires the user token');
    }
    const headers: Record<string, string> = { ...this.supabaseRestHeaders(), Authorization: `Bearer ${authToken}` };
    if (prefer) {
      headers.Prefer = prefer;
    }
    const url = `${this.config.auth.supabaseUrl}/rest/v1/${table}`;
    // Playwright prints the request headers, token included, in its network error message.
    return this.request.fetch(url, { method, headers, params, data }).catch(() => {
      throw new Error(`${method} ${table} failed without a response`);
    });
  }

  private async restSelect<TRow>(
    table: string,
    { params, authToken }: { params: Record<string, string>, authToken: string | null },
  ): Promise<TRow[]> {
    const response = await this.restRequest(table, { params, authToken });
    if (!response.ok()) {
      throw new Error(`Reading ${table} failed with status ${response.status()}`);
    }
    return (await response.json()) as TRow[];
  }
}
