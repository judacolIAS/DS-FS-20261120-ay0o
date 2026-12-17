import { expect, test } from '@playwright/test';
import { stubApiDown, stubReadiness503 } from './support/mock-api';

test.describe('system status failure states (browser-level API stubs)', () => {
  test('degraded: API alive, database not ready, shows a reference id', async ({ page }) => {
    await stubReadiness503(page);
    await page.goto('/system-status');

    await expect(page.getByRole('status').first()).toContainText('database is unavailable');
    await expect(page.getByText('Not ready', { exact: true })).toBeVisible();
    await expect(page.getByText('e2e-stub-503')).toBeVisible();
  });

  test('unreachable: connection failures are reported as API unreachable', async ({ page }) => {
    await stubApiDown(page);
    await page.goto('/system-status');
    await expect(page.getByRole('status').first()).toHaveText('The API cannot be reached.');
  });

  test('recovers on "Check again" once the API answers again', async ({ page }) => {
    await stubApiDown(page);
    await page.goto('/system-status');
    await expect(page.getByRole('status').first()).toHaveText('The API cannot be reached.');

    await page.unroute('**/api/health/**');
    await page.getByRole('button', { name: 'Check again' }).click();
    await expect(page.getByRole('status').first()).toHaveText('All systems operational.');
  });
});
