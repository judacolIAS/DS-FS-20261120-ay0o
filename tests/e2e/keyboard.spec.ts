import { expect, test } from '@playwright/test';

// Mobile emulation has no physical keyboard flow worth asserting here.
test.describe('keyboard and focus', () => {
  test.skip(({ isMobile }) => isMobile, 'keyboard navigation is asserted on desktop projects');

  test('skip link is the first tab stop and moves focus to main', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Skip to main content' });
    await expect(skip).toBeFocused();
    await expect(skip).toBeVisible();

    await page.keyboard.press('Enter');
    await expect(page.locator('main#main')).toBeFocused();
  });

  test('nav links are reachable by keyboard and navigation moves focus to main', async ({
    page,
  }) => {
    await page.goto('/');
    await page.keyboard.press('Tab'); // skip link
    await page.keyboard.press('Tab'); // brand
    await page.keyboard.press('Tab'); // Home
    await page.keyboard.press('Tab'); // System status
    const statusLink = page
      .getByRole('navigation', { name: 'Primary' })
      .getByRole('link', { name: 'System status' });
    await expect(statusLink).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/system-status$/);
    await expect(page.locator('main#main')).toBeFocused();
    await expect(page.getByRole('link', { name: 'System status' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  test('focused links and buttons show a visible focus indicator', async ({ page }) => {
    await page.goto('/system-status');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    const brand = page.getByRole('link', { name: 'Assessment App' }).first();
    await expect(brand).toBeFocused();
    const outline = await brand.evaluate((el) => {
      const style = getComputedStyle(el);
      return { style: style.outlineStyle, width: parseFloat(style.outlineWidth) };
    });
    expect(outline.style).not.toBe('none');
    expect(outline.width).toBeGreaterThanOrEqual(2);

    const check = page.getByRole('button', { name: 'Check again' });
    await check.focus();
    await page.keyboard.press('Tab'); // leave and come back with the keyboard
    await page.keyboard.press('Shift+Tab');
    await expect(check).toBeFocused();
    const ring = await check.evaluate((el) => getComputedStyle(el).boxShadow);
    expect(ring).not.toBe('none');
  });
});
