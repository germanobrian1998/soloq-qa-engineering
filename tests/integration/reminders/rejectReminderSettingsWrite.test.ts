import type { DirectWriteOperation } from '@api/ReminderSettingsApi';
import type { ReminderSaveFailureCode, ReminderSettingsRow } from '@schemas/reminders.types';

import { ApiFixture, expect, test } from '@TestFixture';

interface CallerRow {
  caller: string
  status: number
  code: ReminderSaveFailureCode
  signIn: (api: ApiFixture) => Promise<ApiFixture>
}

async function withoutSession(api: ApiFixture): Promise<ApiFixture> {
  const anonymousApi = new ApiFixture({ request: api.request });
  // Compared as a boolean: a failed assertion would print the token into the public report.
  expect(anonymousApi.reminderSettings.authToken === null, 'the anonymous fixture holds no token').toBe(true);
  const { cookies } = await api.request.storageState();
  expect(cookies.map(cookie => cookie.name).filter(name => name.startsWith('sb-'))).toEqual([]);
  return anonymousApi;
}

const callers: CallerRow[] = [
  { caller: 'not signed in', status: 401, code: 'unauthorized', signIn: withoutSession },
  { caller: 'on the Free plan', status: 403, code: 'pro_required', signIn: async api => api },
];
const operations: DirectWriteOperation[] = ['update', 'insert', 'delete'];

// Declared up front so a setup failure is still reported under the TC: @atc annotates only when it starts.
function atcDetails(testId: string) {
  return { tag: ['@critical'], annotation: { type: 'atc', description: testId } };
}

test.describe('SQ-64: Validate the lock of the reminder settings without Pro access', () => {
  let stored: ReminderSettingsRow | undefined;

  test.beforeEach(async ({ api }) => {
    stored = undefined;
    expect(await api.reminderSettings.getPlan(), 'the test user is on the Free plan').toBe('free');
    stored = await api.reminderSettings.getStoredSettings();
  });

  test.afterEach(async ({ api }) => {
    if (stored) {
      await api.reminderSettings.restoreSettings(stored);
    }
  });

  for (const { caller, status, code, signIn } of callers) {
    test(`SQ-540: should refuse to save reminder settings when the caller is ${caller}`, atcDetails('SQ-540'), async ({ api }) => {
      const callerApi = await signIn(api);

      await callerApi.reminderSettings.rejectSaveWithoutPro({ status, code });

      expect(await api.reminderSettings.getStoredSettings()).toEqual(stored);
    });
  }

  for (const operation of operations) {
    test(`SQ-538: should keep the stored reminder settings unchanged when a Free user sends a direct ${operation}`, atcDetails('SQ-538'), async ({ api }) => {
      await api.reminderSettings.rejectDirectWriteWithoutPro({ operation, stored: stored! });
    });
  }
});
