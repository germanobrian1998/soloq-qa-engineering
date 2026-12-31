# Test Automation Plan: SQ-64

> Ticket: SQ-64, See which features are Pro-only
> Type: integration (API)
> Created: 2026-12-31
> Backend read: `../upex-soloq` at `origin/staging` 322e633b (`src/app/api/reminder-settings/route.ts`, `src/features/reminders/save.ts`, `supabase/migrations/20261229120000_sq64_reminder_settings_pro_write_guard.sql`)

## 1. Ticket Summary

- What to test: who can write the reminder settings, through the app and directly in the data API.
- TC source gate: SQ-538 and SQ-540 read `Candidate`, each with a `Verdict signed:` ROI comment (15230 and 15231, 2026-12-31).
- Route: no user gives 401 `unauthorized`. A valid body from a user without access gives 403 `pro_required`. A malformed body (no boolean `enabled`) gives 400 before the plan is checked; the ranges are checked after it.
- Table: row level security lets the owner read the row. Insert, update and delete also need `has_pro_access()`. `user_id` is unique, and a trigger sets `updated_at` on every update.
- Read on staging before planning: user A is `free` and `active`, and has one row with the default values.

## 2. Architecture Decisions

| Decision | Value | Rationale |
|----------|-------|-----------|
| Component | New `ReminderSettingsApi` | No component covers this resource. `InvoicesApi` is above the `max-lines` limit |
| PostgREST access | Move `restRequest` and `restSelect` from `InvoicesApi` (private) to `ApiBase` (protected) | Second consumer. The alternative, a copy, would duplicate the handling that keeps the token out of network errors. No behaviour change |
| Steps | None | The setup is two reads |
| Fixture | `{ api }` as user A | No browser |
| Anonymous caller (SQ-540) | A second `ApiFixture` that never gets a token | Same pattern as SQ-491 |
| Types | Hand-written in `api/schemas/reminders.types.ts` | The OpenAPI types do not declare the route |
| Test file | New `tests/integration/reminders/rejectReminderSettingsWrite.test.ts` | New resource folder |
| Tags | `@critical` on both | Both Tests carry it in their Xray Gherkin, not as a Jira label. Smoke has every variable they need |

## 3. ATC Registry

Reused: none. No registered ATC covers this resource.

| New ATC | Component | Method |
|---------|-----------|--------|
| SQ-540 | ReminderSettingsApi | `rejectSaveWithoutPro({ status, code })` |
| SQ-538 | ReminderSettingsApi | `rejectDirectWriteWithoutPro({ operation, stored })` |

| New helper (no `@atc`) | Returns |
|------------------------|---------|
| `getPlan()` (`@step`) | the `plan` of the own subscription |
| `getStoredSettings()` (`@step`) | the own row; throws unless there is exactly one |
| `restoreSettings(stored)` (`@step`) | nothing; see section 4 |

Assertions: `atc/`.

## 4. Test Data

| Precondition | Pattern | Source | Risk |
|--------------|---------|--------|------|
| User A on the Free plan | Discover | `getPlan()`, asserted before any write | If the account becomes Pro, the tests stop at the precondition and write nothing |
| Row of user A | Discover | `getStoredSettings()` | None |

Cleanup: `afterEach` calls `restoreSettings(stored)`. It reads the row and does nothing when it is unchanged. When the row differs, it writes the stored values back with the session of user A, inserting the row if it was deleted, and reads it again. If it cannot restore or confirm the row, a failed request included, it throws with the cause and the expected row, because the account may need a repair by hand.

The direct update changes only `frequency_days`, so a broken rule does not turn on reminders. SQ-540 sends `enabled: true`, as its Test says.

## 5. Test Scenarios

### File: tests/integration/reminders/rejectReminderSettingsWrite.test.ts

`describe('SQ-64: Validate the lock of the reminder settings without Pro access')`

`beforeEach`: the plan of user A is `free`; `stored` holds the row.

| Test title | Rows | Test-level assertions |
|------------|------|-----------------------|
| `SQ-540: should refuse to save reminder settings when the caller is {caller}` | not signed in, 401, `unauthorized`; on the Free plan, 403, `pro_required` | the row read by user A equals `stored`, `updated_at` included |
| `SQ-538: should keep the stored reminder settings unchanged when a Free user sends a direct {operation}` | update, insert, delete | none; the ATC reads the row again |

## 6. Implementation Order

1. `ApiBase` and `InvoicesApi`: move the two helpers.
2. Types, then `ReminderSettingsApi`: helpers, then the two ATCs. Register it in `ApiFixture`, with its token set and clear.
3. The test file.
4. `bun run kata:manifest`; the new file and `tests/integration/invoices` on staging; then types, lint and `repo:gates`.

One commit: `test(SQ-64): cover write access to the reminder settings without Pro`.

## 7. Proof that the test can fail (Code phase, local, not committed)

The real rules cannot be turned off on staging, so each fault is made in the test.

| Fault | Expected |
|-------|----------|
| Anonymous fixture given the token of user A | SQ-540 red on the token guard |
| Free row expects 401 | SQ-540 red on the status |
| `stored` altered before the final comparison | SQ-540 and SQ-538 red |
| Direct write sent without the user token | SQ-538 red, 401 is not an accepted refusal |
| Update answer replaced by one changed row (proxy) | SQ-538 red |

## 8. Risks

- `restoreSettings` cannot be proven against a real broken rule. Its unchanged path runs on every test. The fault checks proved that it fails and names the values when the write back is refused; a successful write back was not observed.
- SQ-540 does not detect the loss of the Pro check in the route alone. The route writes with the session of the user, so the table rule changes no row and the route still answers 403 `pro_required`. The product unit test `src/features/reminders/save.test.ts` covers that check. Detecting it here needs another body, which means a change to the signed Test.
- The three write rules are separate. If only the delete rule breaks, SQ-538 deletes the row of user A and the insert rule refuses the write back. Teardown fails and names the row. Every later run stops in `beforeEach` until the row is inserted again with database access (DBHub), with the values from the error.
- `restoreSettings` cannot tell a broken rule from another writer. Nothing else writes the row of user A today.
- `atc_results.json` takes the status of SQ-540 from its ATC, and the unchanged-row check runs after it, because the anonymous caller cannot read the row. If only that check fails, the test is red and that file still says PASS.
- The three plan states left out by the signed scope are not covered here.
- The Spanish error text is not asserted. The Test names only the code.
