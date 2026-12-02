import type { BrowserContext, Page } from '@playwright/test';

export async function mockSession(target: Page | BrowserContext, name = 'automation') {
  await target.route('**/api/v2/me', (route) => route.fulfill({ json: { id: 1, name } }));
}
