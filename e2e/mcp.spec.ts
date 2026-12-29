import { expect, test } from '@playwright/test';
import { mockSession } from './mockSession';

test.use({ locale: 'ru-RU' });

for (const [width, height] of [[2560, 1440], [1366, 768], [390, 844], [320, 640]] as const) {
  test(`manages MCP permissions at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await mockSession(page);
    await page.route('**/api/v1/list', (route) => route.fulfill({ json: [] }));
    await page.route('**/api/v1/auth/credentials', (route) => route.fulfill({ json: [] }));
    await page.addInitScript(() => localStorage.setItem('gkfeed.theme', 'mocha'));
    const secret = 'DEMO_ONLY_' + '0'.repeat(62);
    const name = width === 320 ? 'Я'.repeat(80) : 'Codex';
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: {
        writeText: async (text: string) => {
          if (document.body.dataset.denyCopy) throw new DOMException('Denied', 'NotAllowedError');
          document.body.dataset.clipboard = text;
        },
      } });
    });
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
          expect(request.postDataJSON()).toEqual({ name, days: 90, read: true, write: true, delete: false });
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
    const prompt = `Подключи GKFEED по MCP через Streamable HTTP по адресу ${new URL(page.url()).origin}/mcp. Используй ключ доступа как Bearer-токен. Запроси его через защищённое поле ввода.`;
    const copyPrompt = panel.getByRole('button', { name: 'Скопировать промпт' });
    const copyKey = panel.getByRole('button', { name: 'Скопировать ключ' });
    const form = panel.getByRole('group', { name: 'Новый ключ' });
    await expect(panel.getByText(prompt)).toBeVisible();
    await form.getByPlaceholder('Название ключа').fill(name);
    if (width <= 390) {
      for (const field of await form.locator('.field__control').all()) {
        expect(await field.evaluate(el => el.clientWidth >= el.parentElement!.clientWidth - 2)).toBe(true);
      }
    }
    await panel.getByRole('switch', { name: 'Добавление' }).check();
    const capture = async (state: string) => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      if (process.env.MCP_SCREENSHOTS) {
        await panel.evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
        await panel.screenshot({ path: `.verification/mcp/${width}-${state}.png` });
      }
    };
    await capture('new');
    await panel.getByText('Создать ключ').click();
    await expect(panel.getByText(secret)).toBeVisible();
    const saved = panel.getByRole('group', { name });
    await expect(saved).toBeEnabled();
    await expect(form.getByRole('textbox')).toBeDisabled();
    const body = page.locator('body');
    expect(await body.getAttribute('data-clipboard')).toBeNull();
    await copyKey.click();
    await expect(body).toHaveAttribute('data-clipboard', secret);
    await expect(panel.getByRole('status').filter({ hasText: 'Скопировано' })).toHaveCount(1);
    await capture('created');
    await copyPrompt.click();
    await expect(body).toHaveAttribute('data-clipboard', prompt);
    const promptStatus = panel.locator('.mcp__actions').first().getByRole('status');
    const keyStatus = panel.locator('.mcp__card .mcp__actions').getByRole('status');
    await expect(promptStatus).toHaveText('Скопировано');
    await expect(keyStatus).toBeEmpty();
    await capture('prompt');
    await body.evaluate(el => { el.dataset.denyCopy = 'true'; });
    await copyKey.click();
    await expect(keyStatus).toContainText('Не удалось скопировать');
    await expect(promptStatus).toBeEmpty();
    await capture('key-denied');
    await copyPrompt.click();
    await expect(promptStatus).toContainText('Не удалось скопировать');
    await expect(keyStatus).toBeEmpty();
    await expect(body).toHaveAttribute('data-clipboard', prompt);
    await capture('denied');
    await panel.getByText('Скрыть ключ').click();
    await expect(panel.getByText(secret)).toHaveCount(0);
    await expect(copyKey).toHaveCount(0);
    await expect(panel.getByText(/Не удалось скопировать/)).toHaveCount(0);
    await saved.getByRole('switch', { name: 'Чтение' }).click();
    await expect(saved.getByRole('switch', { name: 'Чтение' })).not.toBeChecked();
    await capture('edited');
    page.once('dialog', (dialog) => dialog.accept());
    await saved.getByText('Отозвать').click();
    await expect(saved).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}
