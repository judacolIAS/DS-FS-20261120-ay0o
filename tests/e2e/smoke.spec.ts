import { expect, test } from '@playwright/test';

// Full chain: production web build -> proxy -> real API (NODE_ENV=test) -> isolated E2E database.
test.describe('smoke @smoke', () => {
  test('home page renders with landmarks and title', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle('Home · Assessment App');
    await expect(page.getByRole('heading', { level: 1, name: 'Assessment App' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Primary' })).toBeVisible();
    await expect(page.getByRole('main')).toBeVisible();
  });

  test('system status reflects the real API and database', async ({ page }) => {
    await page.goto('/system-status');
    await expect(page.getByRole('status').first()).toHaveText('All systems operational.');
    await expect(page.getByText('Running')).toBeVisible();
    await expect(page.getByText('Ready', { exact: true })).toBeVisible();
  });

  test('the API reports the isolated test environment', async ({ request, baseURL }) => {
    const response = await request.get(`${baseURL}/api/health/ready`);
    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({
      status: 'ok',
      info: { database: { status: 'up' } },
    });
    // Swagger is development-only and must not exist in this environment.
    expect((await request.get(`${baseURL}/api/docs`)).status()).toBe(404);
  });

  test('unknown routes show the not-found page', async ({ page }) => {
    await page.goto('/definitely/not/here');
    await expect(page).toHaveTitle('Page not found · Assessment App');
    await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
    await page.getByRole('link', { name: 'Go to the home page' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Assessment App' })).toBeVisible();
  });
});
