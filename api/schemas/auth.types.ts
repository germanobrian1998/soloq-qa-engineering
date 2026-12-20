/**
 * KATA Framework - Type Facade: Auth Domain
 *
 * Supabase Auth is not part of the app OpenAPI spec, so these types are hand-written.
 * Login: POST {SUPABASE_URL}/auth/v1/token?grant_type=password. User info: GET {SUPABASE_URL}/auth/v1/user.
 *
 * Consumed by: tests/components/api/AuthApi.ts
 */

export interface LoginPayload {
  email: string
  password: string
}

export interface SupabaseUser {
  id: string
  email: string
  aud?: string
  role?: string
  email_confirmed_at?: string
  created_at?: string
  [key: string]: unknown
}

export interface TokenResponse {
  access_token: string
  token_type: string
  expires_in: number
  expires_at?: number
  refresh_token: string
  user: SupabaseUser
}

export interface AuthErrorResponse {
  code?: number
  error_code?: string
  msg?: string
  error?: string
  error_description?: string
}

export type UserInfoResponse = SupabaseUser;
