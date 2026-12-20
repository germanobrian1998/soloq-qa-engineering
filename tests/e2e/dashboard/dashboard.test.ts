import { expect, test } from '@TestFixture';

test.describe('SQ-9101: Dashboard', { tag: ['@critical'] }, () => {
  // eslint-disable-next-line kata/no-raw-page-in-spec -- infrastructure check: the saved storage state loads; no Page component exists for it
  test('SQ-9101: should load dashboard when a saved session is restored', async ({ page }) => {
    await page.goto('/');

    await expect(page).not.toHaveURL(/.*\/login.*/);

    await expect(page).toHaveTitle(/.+/);
  });

  test('SQ-9102: should return the current user when the API session is valid', async ({ api }) => {
    const [response, userInfo] = await api.auth.getCurrentUser();

    expect(response.ok()).toBe(true);
    expect(response.status()).toBe(200);
    expect(userInfo.email).toBeDefined();
    expect(userInfo.id).toBeDefined();
  });
});
