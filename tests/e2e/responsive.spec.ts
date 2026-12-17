import { expect, test } from '@playwright/test';

test.describe('responsive layout', () => {
  for (const width of [320, 375, 768, 1280]) {
    test(`no horizontal scrolling at ${width}px (WCAG 1.4.10 reflow)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/system-status');
      await expect(page.getByRole('status').first()).toHaveText('All systems operational.');

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
      await expect(page.getByRole('navigation', { name: 'Primary' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Check again' })).toBeVisible();
    });
  }
});
