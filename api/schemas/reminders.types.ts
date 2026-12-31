// Hand-written: the OpenAPI spec does not declare PUT /reminder-settings.
export type ReminderSaveFailureCode = 'unauthorized' | 'pro_required' | 'payment_pending' | 'plan_unknown' | 'invalid' | 'save_failed';

export interface ReminderSaveRequest {
  enabled: boolean
  frequency_days: number
  max_reminders: number
}

export interface ReminderSaveBody {
  code?: ReminderSaveFailureCode
  error?: string
}

export interface ReminderSettingsRow {
  id: string
  user_id: string
  enabled: boolean | null
  frequency_days: number | null
  max_reminders: number | null
  custom_subject: string | null
  custom_message: string | null
  created_at: string | null
  updated_at: string | null
}
