import { expect, test } from '@playwright/test';
import { mockSession } from './mockSession';

test.use({ locale: 'ru-RU', timezoneId: 'Europe/Berlin' });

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
    page.on('console', (message) => {
      if (message.location().url.endsWith('/mcp-keys/1') && message.text().includes('503')) return;
      if (message.type() === 'error') errors.push(message.text());
    });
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
    const other = { id: '2', name: 'Desktop', read: true, write: false, delete: false, expiresAt: null, lastUsedAt: '2026-12-27T13:30:45Z' };
    let keys: Record<string, unknown>[] = [other];
    let patches = 0;
    let deletes = 0;
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    await page.route('**/api/v2/mcp-keys**', async (route) => {
      const request = route.request();
      switch (request.method()) {
        case 'GET': return route.fulfill({ json: keys });
        case 'POST':
          expect(request.postDataJSON()).toEqual({ name, days: 90, read: true, write: true, delete: false });
          keys = [{ ...request.postDataJSON(), id: '1', expiresAt: '2027-03-27T12:00:00Z', lastUsedAt: null }, other];
          return route.fulfill({ json: { secret } });
        case 'PATCH':
          patches++;
          expect(request.url()).toMatch(/mcp-keys[/]1$/);
          expect(request.postDataJSON()).toEqual({ read: patches === 2, write: true, delete: false });
          keys = [{ ...keys[0], ...request.postDataJSON() }, other];
          break;
        case 'DELETE':
          deletes++;
          expect(request.url()).toMatch(/mcp-keys[/]1$/);
          if (deletes === 1) {
            await pending;
            return route.fulfill({ status: 503 });
          }
          keys = [other];
          break;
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
    const keyName = form.getByRole('textbox', { name: 'Название ключа' });
    const expiry = form.getByRole('combobox', { name: 'Срок действия' });
    const nameLabel = form.getByText('Название ключа', { exact: true });
    const expiryLabel = form.getByText('Срок действия', { exact: true });
    await expect(keyName).toHaveAttribute('placeholder', 'Например, Codex');
    await nameLabel.click();
    await expect(keyName).toBeFocused();
    const placeholderColor = await keyName.evaluate(el => getComputedStyle(el, '::placeholder').color);
    expect(placeholderColor).toBe('rgb(166, 173, 200)');
    await expect(keyName).toHaveCSS('outline', 'rgb(180, 190, 254) solid 2px');
    await keyName.fill(name);
    await expiryLabel.click();
    await expect(expiry).toBeFocused();
    await expect(expiry).toHaveCSS('outline', 'rgb(180, 190, 254) solid 2px');
    await expect(expiry).toHaveValue('90');
    await expiry.selectOption('30');
    await expect(nameLabel).toBeVisible();
    await expect(expiryLabel).toBeVisible();
    await expiry.selectOption('90');
    if (width <= 390) {
      for (const field of await form.locator('.field__control').all()) {
        expect(await field.evaluate(el => el.clientWidth >= el.closest('.mcp__row')!.clientWidth - 2)).toBe(true);
      }
    }
    const permissions = form.getByRole('group', { name: 'Разрешения', exact: true });
    await expect(permissions.getByText('Разрешения', { exact: true })).toBeVisible();
    await expect(permissions.getByRole('switch')).toHaveCount(3);
    const read = permissions.getByRole('switch', { name: 'Чтение', exact: true });
    const add = permissions.getByRole('switch', { name: 'Добавление', exact: true });
    const remove = permissions.getByRole('switch', { name: 'Удаление', exact: true });
    await expect(read).toHaveAccessibleDescription('');
    await expect(add).toHaveAccessibleDescription('Нужно для импорта аккаунтов со скриншотов');
    await expect(remove).toHaveAccessibleDescription('Вместе с лентой удаляются её записи');
    await permissions.getByText('Вместе с лентой удаляются её записи').click();
    await expect(remove).toBeChecked();
    await remove.uncheck();
    await read.uncheck();
    await expect(form.getByRole('button', { name: 'Создать ключ' })).toBeDisabled();
    await expect(form.getByRole('alert')).toHaveCount(0);
    await read.check();
    await add.check();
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
    const promptWidth = (await copyPrompt.boundingBox())!.width;
    await copyPrompt.click();
    await expect(body).toHaveAttribute('data-clipboard', prompt);
    const promptStatus = panel.locator('.mcp__actions').first().getByRole('status');
    const keyStatus = panel.locator('.mcp__card .mcp__actions').getByRole('status');
    await expect(promptStatus).toHaveText('Скопировано');
    await expect(copyPrompt.locator('.copy-label__copied')).toBeVisible();
    expect((await copyPrompt.boundingBox())!.width).toBe(promptWidth);
    const successColor = await promptStatus.evaluate(el => getComputedStyle(el).color);
    await expect(keyStatus).toBeEmpty();
    await capture('prompt');
    await body.evaluate(el => { el.dataset.denyCopy = 'true'; });
    await copyKey.click();
    await expect(keyStatus).toContainText('Не удалось скопировать');
    const errorColor = await keyStatus.evaluate(el => getComputedStyle(el).color);
    expect(errorColor).not.toBe(successColor);
    await expect(promptStatus).toBeEmpty();
    await capture('key-denied');
    await copyPrompt.click();
    await expect(promptStatus).toContainText('Не удалось скопировать');
    await expect(promptStatus).toHaveCSS('color', errorColor);
    await expect(keyStatus).toBeEmpty();
    await expect(body).toHaveAttribute('data-clipboard', prompt);
    await capture('denied');
    await panel.getByText('Скрыть ключ').click();
    await expect(panel.getByText(secret)).toHaveCount(0);
    await expect(copyKey).toHaveCount(0);
    await expect(panel.getByText(/Не удалось скопировать/)).toHaveCount(0);
    await saved.getByRole('switch', { name: 'Чтение' }).click();
    await expect(saved.getByRole('switch', { name: 'Чтение' })).not.toBeChecked();
    await expect(saved).toBeEnabled();
    await capture('edited');
    const desktop = panel.getByRole('group', { name: other.name });
    for (const card of [saved, desktop]) {
      await expect(card.getByRole('group')).toHaveCount(0);
      await expect(card.getByText('Разрешения')).toHaveCount(0);
      for (const right of ['Чтение', 'Добавление', 'Удаление']) {
        await expect(card.getByRole('switch', { name: right, exact: true })).toHaveAccessibleDescription('');
      }
    }
    await expect(saved.locator('.mcp__meta')).toHaveText(['Действует до 27 мар. 2027 г.', 'Ещё не использовался']);
    await expect(desktop.locator('.mcp__meta')).toHaveText(['Бессрочно', 'Использован 27 дек. 2026 г. в 14:30']);
    const write = saved.getByRole('switch', { name: 'Добавление' });
    await write.press('Space');
    await expect(write).toBeChecked();
    await expect(write).toBeFocused();
    await expect(saved.getByRole('alert')).toHaveText('Оставьте хотя бы одно разрешение или отзовите ключ');
    await expect(saved.getByRole('alert')).toHaveCSS('color', errorColor);
    await expect(desktop.getByRole('alert')).toHaveCount(0);
    await capture('minimum');
    await desktop.getByRole('switch', { name: 'Чтение' }).click();
    await expect(desktop.getByRole('alert')).toBeVisible();
    await expect(saved.getByRole('alert')).toBeVisible();
    expect(patches).toBe(1);
    await saved.getByRole('switch', { name: 'Чтение' }).click();
    await expect(saved.getByRole('switch', { name: 'Чтение' })).toBeChecked();
    await expect(saved).toBeEnabled();
    await expect(saved.getByRole('alert')).toHaveCount(0);
    await expect(desktop.getByRole('alert')).toBeVisible();
    expect(patches).toBe(2);

    const trigger = saved.getByRole('button', { name: 'Отозвать' });
    const dialog = page.getByRole('dialog', { name: `Отозвать ключ «${name}»?` });
    const cancel = dialog.getByRole('button', { name: 'Отмена' });
    const confirm = dialog.getByRole('button', { name: 'Отозвать' });
    const captureDialog = async (state: string) => {
      expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true);
      if (process.env.MCP_SCREENSHOTS) await page.screenshot({ path: `.verification/mcp/${width}-${state}.png` });
    };
    await trigger.press('Enter');
    await expect(dialog).toHaveAccessibleDescription('Агенты, которые используют этот ключ, потеряют доступ к GKFEED.');
    await expect(cancel).toBeFocused();
    await captureDialog('revoke');
    await page.keyboard.press('Tab');
    await expect(confirm).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(cancel).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    await trigger.click();
    await cancel.click();
    await expect(trigger).toBeFocused();
    expect(deletes).toBe(0);
    await trigger.click();
    await confirm.click();
    await expect(confirm).toBeDisabled();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    release();
    await expect(dialog.getByRole('alert')).toContainText('Не удалось отозвать ключ');
    await expect(dialog.getByRole('alert')).toHaveCSS('color', errorColor);
    await expect(confirm).toBeFocused();
    await captureDialog('error');
    expect(deletes).toBe(1);
    await confirm.press('Enter');
    await expect(dialog).toHaveCount(0);
    await expect(saved).toHaveCount(0);
    await expect(desktop).toBeEnabled();
    await expect(panel.locator('summary')).toBeFocused();
    expect(deletes).toBe(2);
    expect(errors).toEqual([]);
  });
}
