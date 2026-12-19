import { config, expect, test } from '@TestFixture';

// This spec sends credentials, and a trace would carry them into the published report.
test.use({ trace: 'off' });

test.describe('SQ-9111: User Session API', { tag: ['@critical'] }, () => {
  test('SQ-9111: should get current user with valid token', async ({ api }) => {
    const [response, userData] = await api.auth.getCurrentUser();

    expect(response.status()).toBe(200);
    expect(userData.id).toBeDefined();
    expect(userData.email).toBe(config.testUser.email);
  });

  test('SQ-9112: should fail without token', async ({ api }) => {
    api.clearAuthToken();

    const [response] = await api.auth.getCurrentUser();

    expect(response.status()).toBeGreaterThanOrEqual(400);
    expect(response.status()).toBeLessThan(500);
    expect(response.ok()).toBe(false);
  });

  test('SQ-9113: should be able to re-authenticate', async ({ api }) => {
    api.clearAuthToken();

    const credentials = {
      email: config.testUser.email,
      password: config.testUser.password,
    };

    const [response, tokenData] = await api.auth.authenticateSuccessfully(credentials);

    expect(response.status()).toBe(200);
    expect(tokenData.access_token).toBeDefined();
  });
});
