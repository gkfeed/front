import { expect, test } from '@playwright/test';
import { mockSession } from './mockSession';

for (const [width, height] of [[2560, 1440], [1366, 768], [390, 844]] as const) {
  test(`manages MCP permissions at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await mockSession(page);
    await page.route('**/api/v1/list', (route) => route.fulfill({ json: [] }));
    await page.route('**/api/v1/auth/credentials', (route) => route.fulfill({ json: [] }));
    await page.addInitScript(() => localStorage.setItem('gkfeed.theme', 'mocha'));
    const secret = 'gkf_mcp_demo_only_' + '0'.repeat(54);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('requestfailed', (request) => {
      // StrictMode cancels the first session check and the first passkeys load.
      // Chromium can also discard the empty body after PATCH/DELETE return 204.
      // Check both effects below.
      if (request.failure()?.errorText === 'net::ERR_ABORTED'
        && (request.url().endsWith('/api/v2/me')
          || (request.method() === 'GET' && request.url().endsWith('/api/v1/auth/credentials'))
          || ['PATCH', 'DELETE'].includes(request.method()))) return;
      errors.push(request.url());
    });
    let keys: Record<string, unknown>[] = [];
    await page.route('**/api/v2/mcp-keys**', async (route) => {
      const request = route.request();
      switch (request.method()) {
        case 'GET': return route.fulfill({ json: keys });
        case 'POST':
          expect(request.postDataJSON()).toEqual({ name: 'Codex', days: 90, read: true, write: true, delete: false });
          keys = [{ ...request.postDataJSON(), id: '1', expiresAt: '2027-03-27T12:00:00Z', lastUsedAt: null }];
          return route.fulfill({ json: { secret } });
        case 'PATCH':
          expect(request.postDataJSON()).toEqual({ read: false, write: true, delete: false });
          keys = [{ ...keys[0], ...request.postDataJSON() }];
          break;
        case 'DELETE': keys = []; break;
        default: throw new Error(request.method());
      }
      return route.fulfill({ status: 204 });
    });
    await page.goto('/settings');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'mocha');
    expect(await page.evaluate(() => [innerWidth, innerHeight])).toEqual([width, height]);
    const panel = page.locator('.mcp');
    await panel.locator('summary').click();
    await panel.getByPlaceholder('Key name').fill('Codex');
    await panel.getByRole('switch', { name: 'Add' }).check();
    const capture = async (state: string) => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      if (process.env.MCP_SCREENSHOTS) {
        await panel.screenshot({ path: `.verification/mcp/${width}-${state}.png` });
      }
    };
    await capture('new');
    await panel.getByText('Create key').click();
    await expect(panel.getByText(secret)).toBeVisible();
    const saved = panel.getByRole('group', { name: 'Codex' });
    await expect(saved).toBeEnabled();
    await capture('created');
    await panel.getByText('Hide key').click();
    await expect(panel.getByText(secret)).toHaveCount(0);
    await saved.getByRole('switch', { name: 'Read' }).click();
    await expect(saved.getByRole('switch', { name: 'Read' })).not.toBeChecked();
    await capture('edited');
    page.once('dialog', (dialog) => dialog.accept());
    await saved.getByText('Revoke').click();
    await expect(saved).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}
