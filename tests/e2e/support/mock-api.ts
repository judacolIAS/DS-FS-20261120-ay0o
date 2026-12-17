import type { Page } from '@playwright/test';

/** Browser-level stubs for failure states that cannot be produced on demand against the real API. */
export async function stubReadiness503(page: Page): Promise<void> {
  await page.route('**/api/health/ready', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/problem+json',
      headers: { 'x-request-id': 'e2e-stub-503' },
      body: JSON.stringify({
        type: 'about:blank',
        title: 'Service Unavailable',
        status: 503,
        detail: 'The server could not complete the request.',
        instance: '/api/health/ready',
        requestId: 'e2e-stub-503',
      }),
    }),
  );
}

export async function stubApiDown(page: Page): Promise<void> {
  await page.route('**/api/health/**', (route) => route.abort('connectionrefused'));
}
