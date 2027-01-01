import { expect, test, type Locator, type Page } from '@playwright/test';
import { measureBox, mockItemSnapshot, mockNoItemChanges } from './mockReader';
import { mockSession } from './mockSession';

const ITEM = { id: 20, feed_id: 3, title: 'Shared story', text: '', link: 'https://example.com/story' };
const KEY = { id: 'AQ', name: 'Laptop', created_at: '2026-03-20T12:00:00Z', last_used_at: null };
const MCP_KEY = { id: '1', name: 'Codex', read: true, write: false, delete: false, expiresAt: null, lastUsedAt: null };

async function mockPage(page: Page, name = KEY.name) {
  await mockSession(page);
  await page.route('**/bff/**', (route) => route.fulfill({ status: 404 }));
  await page.route('**/api/v1/list', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/v1/auth/credentials', (route) => route.fulfill({ json: [{ ...KEY, name }] }));
  await page.route('**/api/v2/mcp-keys', (route) => route.fulfill({ json: [MCP_KEY] }));
  await mockItemSnapshot(page, [ITEM]);
  await mockNoItemChanges(page);
}

function surface(dialog: Locator) {
  return dialog.evaluate((element) => {
    const sheet = element.querySelector('.share-dialog__sheet') ?? element;
    const button = element.querySelector('.share-dialog__backdrop');
    const style = getComputedStyle(sheet);
    const title = getComputedStyle(sheet.querySelector('h2')!);
    const backdrop = button ? getComputedStyle(button) : getComputedStyle(element, '::backdrop');
    return {
      radius: style.borderRadius, background: style.backgroundColor, border: style.border, padding: style.padding,
      title: [title.fontSize, title.lineHeight, title.color],
      backdrop: [backdrop.backgroundColor, backdrop.backdropFilter],
    };
  });
}

async function expectEqualButtons(dialog: Locator) {
  const [first, second] = await dialog.locator('form button')
    .evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().width));
  expect(first).toBeGreaterThan(100);
  expect(second).toBeCloseTo(first, 1);
}

for (const width of [1366, 320]) {
  test(`settings dialogs look like the send dialog at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 768 });
    await mockPage(page);
    await page.goto('/reader');
    await page.getByRole('button', { name: 'Send item to a user' }).click();
    const dialog = page.getByRole('dialog');
    const expected = await surface(dialog);
    expect(expected).toMatchObject({ radius: '22px', backdrop: ['rgba(0, 0, 0, 0.62)', 'blur(8px)'] });
    await expectEqualButtons(dialog);

    await page.goto('/settings#security');
    for (const open of [
      () => page.getByRole('button', { name: 'Add passkey' }).click(),
      () => page.locator('.passkeys__remove').click(),
      async () => {
        await page.locator('.mcp > summary').click();
        await page.locator('.mcp__revoke').click();
      },
    ]) {
      await open();
      expect(await surface(dialog)).toEqual(expected);
      await expectEqualButtons(dialog);
      expect((await measureBox(dialog)).width).toBe(Math.min(420, width - 24));
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
    }
  });
}

test('a long settings dialog scrolls in a low window without cutting the focus ring', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 400 });
  await mockPage(page, 'My spare work laptop key '.repeat(12));
  await page.goto('/settings#security');
  await page.locator('.passkeys__remove').click();
  const dialog = page.getByRole('dialog');
  expect(await dialog.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);
  expect(await measureBox(dialog)).toMatchObject({ x: 12, y: 16, width: 366, height: 368 });
  for (const [key, name] of [['Tab', 'Delete'], ['Shift+Tab', 'Cancel']] as const) {
    await dialog.evaluate((element) => element.scrollTo(0, 0));
    await page.keyboard.press(key);
    const button = dialog.getByRole('button', { name });
    await expect(button).toBeFocused();
    // The ring is 2px wide and 3px away from the button.
    await expect(button).toHaveCSS('outline', /solid 2px$/);
    expect(await button.evaluate((element) => {
      const ring = element.getBoundingClientRect();
      const box = element.closest('dialog')!.getBoundingClientRect();
      return ring.left - 5 > box.left && ring.right + 5 < box.right && ring.top - 5 > box.top && ring.bottom + 5 < box.bottom;
    })).toBe(true);
  }
});
