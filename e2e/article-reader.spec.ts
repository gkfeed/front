import { expect, test } from '@playwright/test';
import { measureBox, mockItemWithPreview, mockNoItemChanges } from './mockReader';
import { mockSession } from './mockSession';

const URL = 'https://example.com/story';
const TITLE = 'Example story';

test('keeps the external link icon with the last word when the link wraps', async ({ page }) => {
  await page.route('**/bff/**', route => route.fulfill({ status: 404 }));
  await page.route('**/api/v1/list', route => route.fulfill({ json: [] }));
  await mockSession(page);
  await mockItemWithPreview(page, { id: 10, feed_id: 1, link: URL, title: TITLE }, { type: 'website' });
  await mockNoItemChanges(page);
  await page.goto('/reader?view=review');

  const link = page.getByRole('link', { name: 'Open original' });
  await expect(link).toBeVisible();
  const result = await link.evaluate((element) => {
    const text = element.firstChild as Text;
    const lastLetter = document.createRange();
    lastLetter.setStart(text, text.length - 1);
    lastLetter.setEnd(text, text.length);
    const heights = new Set<number>();
    let detached = 0;
    for (let width = Math.ceil(element.getBoundingClientRect().width); width > 40; width -= 1) {
      element.style.width = `${width}px`;
      const letter = lastLetter.getBoundingClientRect();
      const icon = element.querySelector('svg')!.getBoundingClientRect();
      if (icon.top >= letter.bottom || icon.bottom <= letter.top || icon.left < letter.right) detached += 1;
      heights.add(element.getBoundingClientRect().height);
    }
    return { detached, heights: heights.size };
  });
  // One line and two lines: the link did wrap, and the icon never added a third line.
  expect(result).toEqual({ detached: 0, heights: 2 });
});

for (const { locale, read, summarize, summarizing } of [
  { locale: 'ru-RU', read: 'Читать статью', summarize: 'Кратко', summarizing: 'Готовим…' },
  { locale: 'en-US', read: 'Read article', summarize: 'Summary', summarizing: 'Summarizing…' },
]) {
  test.describe(locale, () => {
    test.use({ locale });

    for (const width of [320, 390, 1366]) {
      test(`keeps the article toolbar aligned and tappable at ${width}px`, async ({ page, context }) => {
        await page.setViewportSize({ width, height: 700 });
        await page.route('**/bff/**', route => route.fulfill({ status: 404 }));
        await page.route('**/api/v1/list', route => route.fulfill({ json: [] }));
        await mockSession(page);
        await mockItemWithPreview(page, { id: 10, feed_id: 1, link: URL, title: TITLE }, { type: 'article' });
        await mockNoItemChanges(page);
        await page.route('**/bff/article?**', route => route.fulfill({
          json: { url: URL, title: TITLE, byline: null, excerpt: null, blocks: [{ type: 'paragraph', text: 'Article text.' }] },
        }));
        // The summary stays pending so that the longer busy label can be measured.
        await page.route('**/bff/article-summary?**', () => {});
        await context.route(URL, route => route.fulfill({ contentType: 'text/html', body: 'Original' }));

        await page.goto('/reader?view=review');
        const link = page.getByRole('link', { name: read, exact: true });
        await link.click();
        const toolbar = page.locator('.article-reader__toolbar');
        const back = toolbar.locator('.article-reader__close');
        const summary = toolbar.locator('.article-reader__summary-button');
        const original = toolbar.getByRole('link');
        await expect(back).toBeFocused();

        const expectAligned = async (centered: boolean) => {
          const [bar, left, middle, right] = await Promise.all([toolbar, back, summary, original].map(measureBox));
          expect(bar.height).toBe(64);
          expect(left.height).toBeGreaterThanOrEqual(44);
          expect(right.height).toBeGreaterThanOrEqual(44);
          expect(left.x).toBeGreaterThanOrEqual(bar.x);
          expect(middle.x).toBeGreaterThanOrEqual(left.x + left.width);
          expect(right.x).toBeGreaterThanOrEqual(middle.x + middle.width);
          expect(right.x + right.width).toBeLessThanOrEqual(bar.x + bar.width);
          if (centered) {
            expect(Math.abs(middle.x + middle.width / 2 - bar.x - bar.width / 2)).toBeLessThanOrEqual(1);
          }
          expect(await toolbar.evaluate(element => [element, ...element.children]
            .every(({ scrollWidth, clientWidth }) => scrollWidth <= clientWidth))).toBe(true);
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        };

        await expect(summary).toHaveText(summarize);
        await expect(summary).toBeEnabled();
        await expectAligned(true);
        await summary.click();
        await expect(summary).toHaveText(summarizing);
        await expect(summary).toBeDisabled();
        // The longest labels may push the button off center on the narrowest screens.
        await expectAligned(width > 320);

        const originalBox = await measureBox(original);
        const popup = page.waitForEvent('popup');
        await page.mouse.click(originalBox.x + originalBox.width / 2, originalBox.y + originalBox.height - 2);
        await expect(await popup).toHaveURL(URL);

        const backBox = await measureBox(back);
        await page.mouse.click(backBox.x + backBox.width / 2, backBox.y + 2);
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(link).toBeFocused();
      });
    }
  });
}

for (const width of [390, 1366]) {
  test(`scrolls wide code inside its block at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await page.route('**/bff/**', route => route.fulfill({ status: 404 }));
    await page.route('**/api/v1/list', route => route.fulfill({ json: [] }));
    await mockSession(page);
    await mockItemWithPreview(page, { id: 10, feed_id: 1, link: URL, title: TITLE }, { type: 'article' });
    await mockNoItemChanges(page);
    await page.route('**/bff/article?**', route => route.fulfill({ json: {
      url: URL, title: TITLE, byline: null, excerpt: null,
      blocks: [{ type: 'code', text: `first\n  ${'wide '.repeat(60)}` }, { type: 'paragraph', text: 'x'.repeat(300) }],
    } }));

    await page.goto('/reader?view=review');
    await page.locator('a[href="https://example.com/story"]').first().click();
    const code = page.locator('.article-reader__article pre');
    await expect(code).toBeVisible();
    expect(await code.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(true);
    expect(await page.locator('.article-reader__content')
      .evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    await code.focus();
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => code.evaluate(element => element.scrollLeft)).toBeGreaterThan(0);
  });
}
