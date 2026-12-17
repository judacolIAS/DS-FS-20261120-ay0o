import { expect, test } from '@playwright/test';
import { axeViolations } from './support/axe';
import { stubApiDown, stubReadiness503 } from './support/mock-api';

// Automated axe rules find only a subset of WCAG issues; see docs/TESTING.md for the manual checklist.
test.describe('automated accessibility (axe, WCAG 2.x A/AA tags) @a11y', () => {
  for (const path of ['/', '/system-status', '/definitely/not/here']) {
    test(`no axe violations on ${path}`, async ({ page }) => {
      await page.goto(path);
      if (path === '/system-status') {
        await expect(page.getByRole('status').first()).toHaveText('All systems operational.');
      }
      expect(await axeViolations(page)).toEqual([]);
    });
  }

  test('no axe violations in the degraded state', async ({ page }) => {
    await stubReadiness503(page);
    await page.goto('/system-status');
    await expect(page.getByText('Not ready', { exact: true })).toBeVisible();
    expect(await axeViolations(page)).toEqual([]);
  });

  test('no axe violations in the unreachable state', async ({ page }) => {
    await stubApiDown(page);
    await page.goto('/system-status');
    await expect(page.getByText('The API cannot be reached.')).toBeVisible();
    expect(await axeViolations(page)).toEqual([]);
  });
});
