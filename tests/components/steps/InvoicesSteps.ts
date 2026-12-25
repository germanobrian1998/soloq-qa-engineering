import type { ApiFixture } from '@ApiFixture';
import type { Client, CreateClientRequest } from '@schemas/clients.types';
import type { CreatedInvoice } from '@schemas/invoices.types';

import { randomUUID } from 'node:crypto';

import { test } from '@playwright/test';
import { TestContext } from '@TestContext';

export interface TwoUserFixtures {
  api: ApiFixture
  otherApi: ApiFixture
  testKey: string
}

export interface TwoUserDrafts {
  prefix: string
  ownerId: string
  ownClientId: string
  ownInvoiceId: string
  foreignClientId: string
  foreignInvoiceId: string
  foreignOwnerToken: string
}

export interface DraftToSend {
  client: Client
  clientPayload: CreateClientRequest
  invoice: CreatedInvoice
  email: string
}

export type DraftLetter = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';

export interface DraftsToSort {
  clientId: string
  prefix: string
  ids: Record<DraftLetter, string>
}

const DRAFTS_TO_SORT: { letter: DraftLetter, total: number, dueInDays: number }[] = [
  { letter: 'A', total: 1000, dueInDays: 10 },
  { letter: 'B', total: 50, dueInDays: 30 },
  { letter: 'C', total: 99.99, dueInDays: 20 },
  { letter: 'D', total: 50, dueInDays: 20 },
  { letter: 'E', total: 9, dueInDays: 5 },
  { letter: 'F', total: 100, dueInDays: 20 },
];

const DAY_MS = 86_400_000;

export class InvoicesSteps extends TestContext {
  // Staging Resend accepts `delivered+<label>@resend.dev` and rejects example.com; the label keeps each client email unique.
  deliverableEmail(): string {
    return `delivered+sq42-${randomUUID().slice(0, 8)}@resend.dev`;
  }

  async createDraftToSend(
    api: ApiFixture,
    { email = this.deliverableEmail(), itemCount = 2 }: { email?: string, itemCount?: number } = {},
  ): Promise<DraftToSend> {
    const [, client, clientPayload] = await api.clients.createClientSuccessfully(this.data.createClient({ email }));
    const payload = this.data.createInvoice({
      clientId: client.id,
      // The default can fall on today, and a sent invoice past due shows as overdue.
      dueDate: new Date(Date.now() + 30 * DAY_MS).toISOString().slice(0, 10),
    });
    const [, invoice] = await api.invoices.createInvoiceSuccessfully({
      ...payload,
      items: payload.items?.slice(0, itemCount),
    });
    return { client, clientPayload, invoice, email };
  }

  async removeCreatedData(api: ApiFixture): Promise<void> {
    const { annotations } = test.info();
    for (const { id, reason } of await api.invoices.keepUndeletableAsResidue()) {
      annotations.push({ type: 'residue', description: `invoice ${id} ${reason}` });
    }
    for (const failure of [...await api.invoices.cleanup(), ...await api.clients.cleanup()]) {
      console.warn(`Teardown: ${failure}`);
      annotations.push({ type: 'teardown-failure', description: failure });
    }
  }

  // Both fixtures come from the caller, so its teardown reaches user B's rows even when this setup throws.
  async createDraftsForTwoUsers({ api, otherApi, testKey }: TwoUserFixtures): Promise<TwoUserDrafts> {
    if (!api.authToken) {
      throw new Error('User A has no token: the api-setup project must run first');
    }
    const prefix = this.uniquePrefix(testKey);

    const [, foreignClient] = await api.clients.createClientSuccessfully(this.data.createClient());
    const [, foreignInvoice] = await api.invoices.createInvoiceSuccessfully(
      this.data.createInvoice({ clientId: foreignClient.id, invoiceNumber: `${prefix}-A` }),
    );

    const [, session] = await otherApi.auth.authenticateSuccessfully(this.config.testUserB);
    otherApi.setAuthToken(session.access_token);
    const [, ownClient] = await otherApi.clients.createClientSuccessfully(this.data.createClient());
    const [, ownInvoice] = await otherApi.invoices.createInvoiceSuccessfully(
      this.data.createInvoice({ clientId: ownClient.id, invoiceNumber: `${prefix}-B` }),
    );
    // A search by prefix must leave this draft out, which exposes a search that is ignored.
    await otherApi.invoices.createInvoiceSuccessfully(
      this.data.createInvoice({ clientId: ownClient.id, invoiceNumber: `${this.uniquePrefix(testKey)}-B` }),
    );

    return {
      prefix,
      ownerId: session.user.id,
      ownClientId: ownClient.id,
      ownInvoiceId: ownInvoice.id,
      foreignClientId: foreignClient.id,
      foreignInvoiceId: foreignInvoice.id,
      foreignOwnerToken: api.authToken,
    };
  }

  // Created one after the other: the order of creation decides the ties.
  async createDraftsToSort(api: ApiFixture): Promise<DraftsToSort> {
    const prefix = this.uniquePrefix('SQ371');
    const today = Date.now();
    const [, client] = await api.clients.createClientSuccessfully(this.data.createClient());

    const ids: Partial<Record<DraftLetter, string>> = {};
    const issueDates = new Set<string | undefined>();
    for (const { letter, total, dueInDays } of DRAFTS_TO_SORT) {
      const [, invoice] = await api.invoices.createInvoiceSuccessfully(this.data.createInvoice({
        clientId: client.id,
        invoiceNumber: `${prefix}-${letter}`,
        dueDate: new Date(today + dueInDays * DAY_MS).toISOString().slice(0, 10),
        taxRate: 0,
        items: [{ description: `QA draft ${letter}`, quantity: 1, unitPrice: total }],
      }));
      ids[letter] = invoice.id;
      issueDates.add(invoice.issue_date);
    }

    if (issueDates.size !== 1 || issueDates.has(undefined)) {
      throw new Error(`The drafts must share one issue date, got ${[...issueDates].join(', ')}: the run may have crossed midnight`);
    }
    return { clientId: client.id, prefix, ids: ids as Record<DraftLetter, string> };
  }

  private uniquePrefix(testKey: string): string {
    return `${testKey}-${randomUUID().slice(0, 8)}`;
  }
}
