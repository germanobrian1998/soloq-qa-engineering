import type { RestRequestOptions } from '@api/ApiBase';
import type { APIResponse } from '@playwright/test';
import type {
  ReminderSaveBody,
  ReminderSaveFailureCode,
  ReminderSaveRequest,
  ReminderSettingsRow,
} from '@schemas/reminders.types';
import type { TestContextOptions } from '@TestContext';

import { ApiBase } from '@api/ApiBase';
import { expect } from '@playwright/test';
import { atc, step } from '@utils/decorators';

export type DirectWriteOperation = 'update' | 'insert' | 'delete';

const TABLE = 'reminder_settings';
const RLS_VIOLATION = '42501';
const VALID_SAVE: ReminderSaveRequest = { enabled: true, frequency_days: 5, max_reminders: 4 };

function directWrite(operation: DirectWriteOperation, stored: ReminderSettingsRow): RestRequestOptions {
  const ownRow = { id: `eq.${stored.id}` };
  const otherFrequency = stored.frequency_days === 5 ? 6 : 5;
  switch (operation) {
    case 'update':
      return { method: 'PATCH', params: ownRow, data: { frequency_days: otherFrequency } };
    case 'insert':
      return { method: 'POST', data: { user_id: stored.user_id, enabled: false, frequency_days: otherFrequency, max_reminders: 4 } };
    case 'delete':
      return { method: 'DELETE', params: ownRow };
  }
}

// The table trigger sets updated_at on every update, so a restored row never gets its old value back.
function withoutUpdatedAt({ updated_at: _updatedAt, ...row }: ReminderSettingsRow) {
  return row;
}

export class ReminderSettingsApi extends ApiBase {
  constructor(options: TestContextOptions) {
    super(options);
  }

  private async readRows(params: Record<string, string>): Promise<ReminderSettingsRow[]> {
    return this.restSelect<ReminderSettingsRow>(TABLE, { params, authToken: this.authToken });
  }

  @step
  async getPlan(): Promise<string> {
    const rows = await this.restSelect<{ plan: string }>('subscription', { params: { select: 'plan' }, authToken: this.authToken });
    if (rows.length !== 1) {
      throw new Error(`Expected one own subscription, found ${rows.length}`);
    }
    return rows[0].plan;
  }

  @step
  async getStoredSettings(): Promise<ReminderSettingsRow> {
    const rows = await this.readRows({ select: '*' });
    if (rows.length !== 1) {
      throw new Error(`Expected one own row in ${TABLE}, found ${rows.length}`);
    }
    return rows[0];
  }

  @step
  async restoreSettings(stored: ReminderSettingsRow): Promise<void> {
    let cause: string;
    try {
      const [current] = await this.readRows({ select: '*' });
      if (current && JSON.stringify(current) === JSON.stringify(stored)) {
        return;
      }
      const { id, ...columns } = stored;
      const response = await (current
        ? this.restRequest(TABLE, { method: 'PATCH', params: { id: `eq.${id}` }, data: columns })
        : this.restRequest(TABLE, { method: 'POST', data: { ...stored } }));

      const [restored] = await this.readRows({ select: '*' });
      if (restored && JSON.stringify(withoutUpdatedAt(restored)) === JSON.stringify(withoutUpdatedAt(stored))) {
        return;
      }
      cause = `the write back answered ${response.status()}`;
    }
    catch (error) {
      cause = error instanceof Error ? error.message : String(error);
    }
    throw new Error(`The ${TABLE} row of the test user could not be confirmed or restored (${cause}). Expected row: ${JSON.stringify(stored)}`);
  }

  @atc('SQ-540')
  async rejectSaveWithoutPro(
    expected: { status: number, code: ReminderSaveFailureCode },
  ): Promise<[APIResponse, ReminderSaveBody, ReminderSaveRequest]> {
    const [response, body, payload] = await this.apiPUT<ReminderSaveBody, ReminderSaveRequest>('/reminder-settings', VALID_SAVE);

    expect(response.status()).toBe(expected.status);
    expect(body).toEqual({ code: expected.code, error: expect.any(String) });

    return [response, body, payload];
  }

  @atc('SQ-538')
  async rejectDirectWriteWithoutPro(
    { operation, stored }: { operation: DirectWriteOperation, stored: ReminderSettingsRow },
  ): Promise<[APIResponse, unknown, RestRequestOptions['data']]> {
    const write = directWrite(operation, stored);
    const response = await this.restRequest(TABLE, { ...write, prefer: 'return=representation' });
    const body = await this.getResponseJsonObject<unknown>(response);
    const answer = { status: response.status(), body };
    const refused = { status: 403, body: expect.objectContaining({ code: RLS_VIOLATION }) };

    if (operation === 'insert' || response.status() === 403) {
      expect(answer).toEqual(refused);
    }
    else {
      expect(answer).toEqual({ status: 200, body: [] });
    }
    expect(await this.readRows({ id: `eq.${stored.id}`, select: '*' })).toEqual([stored]);

    return [response, body, write.data];
  }
}
