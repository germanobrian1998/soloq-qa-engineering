import type { TestCredentials, TestUser } from '@data/types';
import type { CreateClientRequest } from '@schemas/clients.types';
import type { CreateInvoiceRequest } from '@schemas/invoices.types';

import { faker } from '@faker-js/faker';

const DEFAULT_TAX_RATE = 21;

export class DataFactory {
  private static uniqueId(): string {
    return `${Date.now()}-${faker.string.alphanumeric(6)}`;
  }

  private static testEmail(prefix = 'test'): string {
    const id = faker.string.alphanumeric(6).toLowerCase();
    const name = faker.person.firstName().toLowerCase();
    return `${prefix}.${name}.${id}@example.com`;
  }

  private static securePassword(): string {
    return `Test${faker.string.alphanumeric(8)}!`;
  }

  static createUser(overrides?: Partial<TestUser>): TestUser {
    const firstName = faker.person.firstName();
    const lastName = faker.person.lastName();

    return {
      email: this.testEmail(),
      password: this.securePassword(),
      name: `${firstName} ${lastName}`,
      firstName,
      lastName,
      ...overrides,
    };
  }

  static createCredentials(overrides?: Partial<TestCredentials>): TestCredentials {
    return {
      email: this.testEmail(),
      password: this.securePassword(),
      ...overrides,
    };
  }

  static createClient(overrides?: Partial<CreateClientRequest>): CreateClientRequest {
    return {
      name: `QA ${faker.person.fullName()}`.slice(0, 100),
      email: this.testEmail('qa.client'),
      company: faker.company.name().slice(0, 100),
      ...overrides,
    };
  }

  static createInvoice({ clientId, ...overrides }: { clientId: string } & Partial<CreateInvoiceRequest>): CreateInvoiceRequest {
    return {
      clientId,
      dueDate: faker.date.soon({ days: 30 }).toISOString().slice(0, 10),
      taxRate: DEFAULT_TAX_RATE,
      items: [
        {
          description: `QA service ${faker.string.alphanumeric(6)}`,
          quantity: faker.number.int({ min: 1, max: 10 }),
          unitPrice: faker.number.int({ min: 10, max: 500 }),
        },
        {
          description: `QA support ${faker.string.alphanumeric(6)}`,
          quantity: faker.number.int({ min: 1, max: 10 }),
          unitPrice: faker.number.int({ min: 10, max: 500 }),
        },
      ],
      ...overrides,
    };
  }

  static createTestId(prefix = 'test'): string {
    return `${prefix}-${this.uniqueId()}`;
  }
}

export default DataFactory;
