import type { ApiFixture } from '@ApiFixture';

import { randomUUID } from 'node:crypto';

import { TestContext } from '@TestContext';

export interface TwoUserFixtures {
  api: ApiFixture
  otherApi: ApiFixture
}

export interface TwoUserDrafts {
  prefix: string
  ownerId: string
  ownInvoiceId: string
  foreignInvoiceId: string
  foreignOwnerToken: string
}

export class InvoicesSteps extends TestContext {
  // Both fixtures come from the caller, so its teardown reaches user B's rows even when this setup throws.
  async createDraftsForTwoUsers({ api, otherApi }: TwoUserFixtures): Promise<TwoUserDrafts> {
    if (!api.authToken) {
      throw new Error('User A has no token: the api-setup project must run first');
    }
    const prefix = this.uniquePrefix();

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
      this.data.createInvoice({ clientId: ownClient.id, invoiceNumber: `${this.uniquePrefix()}-B` }),
    );

    return {
      prefix,
      ownerId: session.user.id,
      ownInvoiceId: ownInvoice.id,
      foreignInvoiceId: foreignInvoice.id,
      foreignOwnerToken: api.authToken,
    };
  }

  private uniquePrefix(): string {
    return `SQ393-${randomUUID().slice(0, 8)}`;
  }
}
