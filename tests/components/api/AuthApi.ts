import type { APIResponse } from '@playwright/test';
import type { AuthErrorResponse, LoginPayload, TokenResponse, UserInfoResponse } from '@schemas/auth.types';
import type { TestContextOptions } from '@TestContext';

import { ApiBase } from '@api/ApiBase';
import { expect } from '@playwright/test';
import { attachRequestResponseToAllure } from '@utils/allure';
import { atc, step } from '@utils/decorators';

export type { AuthErrorResponse, LoginPayload, TokenResponse, UserInfoResponse } from '@schemas/auth.types';

export class AuthApi extends ApiBase {
  constructor(options: TestContextOptions) {
    super(options);
  }

  private supabaseHeaders(): Record<string, string> {
    const { supabaseUrl, supabaseAnonKey } = this.config.auth;
    if (!supabaseUrl || !supabaseAnonKey) {
      throw new Error('SUPABASE_URL and SUPABASE_ANON_KEY must be set in .env');
    }
    return { 'Accept': '*/*', 'Content-Type': 'application/json', 'apikey': supabaseAnonKey };
  }

  private redactTokens<TBody>(body: TBody): TBody {
    if (typeof body !== 'object' || body === null) {
      return body;
    }
    const redacted = { ...body } as Record<string, unknown>;
    for (const key of ['access_token', 'refresh_token']) {
      if (key in redacted) {
        redacted[key] = '***';
      }
    }
    return redacted as TBody;
  }

  private async supabasePostLogin<TBody>(credentials: LoginPayload): Promise<[APIResponse, TBody]> {
    const headers = this.supabaseHeaders();
    const url = `${this.config.auth.supabaseUrl}${this.config.auth.loginEndpoint}`;
    const response = await this.request.post(url, {
      headers,
      data: credentials,
      timeout: this.config.browser.defaultTimeout,
    });
    const body = await this.getResponseJsonObject<TBody>(response);
    await attachRequestResponseToAllure({
      url,
      method: 'POST',
      responseBody: this.redactTokens(body),
      requestBody: { email: credentials.email, password: '***' },
    });
    return [response, body];
  }

  @step
  async getCurrentUser(): Promise<[APIResponse, UserInfoResponse]> {
    const headers = this.supabaseHeaders();
    if (this.authToken) {
      headers.Authorization = `Bearer ${this.authToken}`;
    }
    const url = `${this.config.auth.supabaseUrl}${this.config.auth.meEndpoint}`;
    const response = await this.request.get(url, {
      headers,
      timeout: this.config.browser.defaultTimeout,
    });
    const body = await this.getResponseJsonObject<UserInfoResponse>(response);
    await attachRequestResponseToAllure({ url, method: 'GET', responseBody: body });
    return [response, body];
  }

  @atc('SQ-9001')
  async authenticateSuccessfully(
    credentials: LoginPayload,
  ): Promise<[APIResponse, TokenResponse, LoginPayload]> {
    const [response, body] = await this.supabasePostLogin<TokenResponse>(credentials);

    expect(response.status()).toBe(200);
    expect(body.access_token).toBeDefined();
    expect(body.token_type).toMatch(/^bearer$/i);
    expect(body.expires_in).toBeGreaterThan(0);

    this.setAuthToken(body.access_token);

    const [meResponse, meBody] = await this.getCurrentUser();
    expect(meResponse.status()).toBe(200);
    expect(meBody.id).toBeDefined();
    expect(meBody.email).toBe(credentials.email);

    return [response, body, credentials];
  }

  @atc('SQ-9002')
  async loginWithInvalidCredentials(
    credentials: LoginPayload,
  ): Promise<[APIResponse, AuthErrorResponse, LoginPayload]> {
    const [response, body] = await this.supabasePostLogin<AuthErrorResponse & { access_token?: string }>(credentials);

    expect(response.status()).toBeGreaterThanOrEqual(400);
    expect(response.status()).toBeLessThan(500);
    expect(response.ok()).toBe(false);
    expect(body.access_token).toBeUndefined();

    return [response, body, credentials];
  }
}
