import { expect, test, type Locator } from '@playwright/test';
import { mockSession } from './mockSession';

test.use({ colorScheme: 'light' });

// These labels sit on opaque surfaces. Resolve color-mix() through Chromium
// and check ancestor opacity separately so a faded fieldset cannot pass.
async function expectReadable(label: Locator, surface: Locator) {
  const background = await surface.evaluate(element => getComputedStyle(element).backgroundColor);
  const contrast = await label.evaluate((element, background) => {
    const context = document.createElement('canvas').getContext('2d')!;
    function luminance(color: string) {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      const [r, g, b, alpha] = context.getImageData(0, 0, 1, 1).data;
      if (alpha !== 255) throw new Error('Expected an opaque color');
      const linear = (channel: number) => {
        const value = channel / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
    }
    for (let node: Element | null = element; node; node = node.parentElement) {
      if (getComputedStyle(node).opacity !== '1') throw new Error('Label is faded');
    }
    return (luminance(background) + 0.05) / (luminance(getComputedStyle(element).color) + 0.05);
  }, background);
  expect(contrast).toBeGreaterThanOrEqual(4.5);
}

test('Latte keeps feed error metadata readable on the pink card', async ({ page }) => {
  await page.goto('/__verify/feed-error/reader?view=review');
  const card = page.locator('.reader-card--feed-error');
  await expect(card).toBeVisible();
  await expectReadable(card.locator('.reader-card__meta'), card);
});

test('Latte keeps locked MCP permissions and plugin choices readable', async ({ page }) => {
  await mockSession(page);
  await page.route('**/api/v1/list', route => route.fulfill({ json: [] }));
  await page.route('**/api/v1/auth/credentials', route => route.fulfill({ json: [] }));
  await page.route('**/api/v2/mcp-keys', route => route.fulfill({
    json: route.request().method() === 'POST' ? { secret: 'DEMO_ONLY_' + '0'.repeat(62) } : [],
  }));
  await page.goto('/settings');
  await page.locator('.mcp summary').click();
  const form = page.locator('.mcp fieldset').first();
  const row = form.locator('.settings-row').first();
  await expect(row).toHaveCSS('cursor', 'pointer');
  await form.getByRole('textbox').fill('Codex');
  await form.locator('button[type=submit]').click();
  const toggle = row.getByRole('switch');
  await expect(toggle).toBeDisabled();
  await expect(toggle).toHaveCSS('cursor', 'default');
  await expect(row).toHaveCSS('cursor', 'default');
  await expectReadable(row, form);
  const expiry = form.getByRole('combobox');
  await expectReadable(expiry, expiry);
  await expectReadable(form.locator('.mcp__hint').first(), form);

  await page.getByText('Plugins', { exact: true }).click();
  await page.getByRole('switch', { name: 'TikTok', exact: true }).uncheck();
  const preview = page.getByRole('radio', { name: 'Preview', exact: true });
  await expect(preview).toBeDisabled();
  await expect(preview).toHaveCSS('cursor', 'default');
  await expectReadable(preview, page.getByRole('radiogroup').filter({ has: preview }));
});
