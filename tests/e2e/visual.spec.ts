import { expect, test } from '@playwright/test';

// Baselines live in tests/e2e/visual.spec.ts-snapshots/ and are OS-specific (-win32, -linux).
// Regenerate deliberately with `pnpm test:e2e:update-visual` and review the images before committing.
test.describe('visual baselines', () => {
  test('home', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page).toHaveScreenshot('home.png', { fullPage: true });
  });

  test('system status (operational)', async ({ page }) => {
    await page.goto('/system-status');
    await expect(page.getByRole('status').first()).toHaveText('All systems operational.');
    await expect(page).toHaveScreenshot('system-status.png', {
      fullPage: true,
      mask: [page.getByText(/Last checked at/)], // time varies per run
    });
  });

  test('not found', async ({ page }) => {
    await page.goto('/nope');
    await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
    await expect(page).toHaveScreenshot('not-found.png', { fullPage: true });
  });

  test.describe('mobile viewport', () => {
    test.use({ viewport: { width: 375, height: 812 } });

    test('system status (operational)', async ({ page }) => {
      await page.goto('/system-status');
      await expect(page.getByRole('status').first()).toHaveText('All systems operational.');
      await expect(page).toHaveScreenshot('system-status-mobile.png', {
        fullPage: true,
        mask: [page.getByText(/Last checked at/)],
      });
    });
  });
});
