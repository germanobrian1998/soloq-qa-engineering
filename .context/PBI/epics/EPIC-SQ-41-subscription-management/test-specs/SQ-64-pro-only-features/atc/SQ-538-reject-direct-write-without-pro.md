# ATC Spec: SQ-538, rejectDirectWriteWithoutPro

## Contract

```typescript
@atc('SQ-538')
async rejectDirectWriteWithoutPro(args: { operation: 'update' | 'insert' | 'delete', stored: ReminderSettingsRow }): Promise<[APIResponse, unknown, RestRequestOptions['data']]>
```

- Component: `ReminderSettingsApi`, as user A.
- Precondition: user A is on the Free plan and `stored` is the own row. The test proves both.
- Action: one request to the data API, table `reminder_settings`, with `Prefer: return=representation`.

| Operation | Request |
|-----------|---------|
| update | `PATCH ?id=eq.{stored.id}`, a valid `frequency_days` different from the stored one |
| insert | `POST`, the own `user_id` with valid values |
| delete | `DELETE ?id=eq.{stored.id}` |

## Fixed assertions

1. insert: status 403 and code `42501`. If the rule failed, the unique key on `user_id` would answer 409, which fails here.
2. update and delete: 403 with code `42501`, or 200 with an empty list. Any other answer fails, 401 included.
3. The row, read with the same `id` filter, equals `stored`, `updated_at` included. So an empty list cannot come from a filter that matches nothing.

## Teardown

`restoreSettings(stored)`. If only the delete rule broke, the write back is refused and the row needs a repair by hand. See section 8 of the plan.
