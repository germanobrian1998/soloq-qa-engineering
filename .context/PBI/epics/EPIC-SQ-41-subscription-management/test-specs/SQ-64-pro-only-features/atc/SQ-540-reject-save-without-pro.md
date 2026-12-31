# ATC Spec: SQ-540, rejectSaveWithoutPro

## Contract

```typescript
@atc('SQ-540')
async rejectSaveWithoutPro(expected: { status: number, code: ReminderSaveFailureCode }): Promise<[APIResponse, ReminderSaveBody, ReminderSaveRequest]>
```

- Component: `ReminderSettingsApi`, on the fixture of the caller.
- Precondition: the caller has no Pro access. The test proves it.
- Action: one `PUT /reminder-settings` with `{ enabled: true, frequency_days: 5, max_reminders: 4 }`.

## Fixed assertions

1. Status equals `expected.status`.
2. Body equals `{ code: expected.code, error: <any string> }`, so `settings` or any other key fails it.

## Limit

The route and the table rule give the same answer on the Free plan, so this ATC does not detect the loss of the Pro check in the route alone. See section 8 of the plan.

## Test flow

1. `beforeEach`: plan is `free`, `stored` is read.
2. Build the caller. Not signed in: a new `ApiFixture`; its token is null (compared as a boolean, so a failure does not print it) and the request context holds no `sb-` cookie. Free plan: `api`.
3. `caller.reminderSettings.rejectSaveWithoutPro({ status, code })`.
4. As user A: `getStoredSettings()` equals `stored`.

## Teardown

`restoreSettings(stored)`.
