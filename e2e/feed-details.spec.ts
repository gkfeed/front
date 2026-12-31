import { expect, test } from '@playwright/test';

test('opens, copies and confirms deletion of a fixture feed from List', async ({ page, context }) => {
  const address = 'https://example.com/fixture-feed';
  await context.route(address, (route) => route.fulfill({ body: 'Mock source' }));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (value: string) => { document.body.dataset.copied = value; } },
    });
  });
  await page.goto('/__verify/text/');
  const feed = page.getByRole('link', { name: 'Open feed Fixture feed 1' });
  await feed.click();
  await page.getByRole('link', { name: 'All feeds' }).click();
  await feed.click();

  const [popup] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: 'Open', exact: true }).click(),
  ]);
  await expect(popup).toHaveURL(address);
  await popup.close();
  const copy = page.getByRole('button', { name: 'Copy' });
  const box = await copy.boundingBox();
  await copy.click();
  await expect(copy).toHaveText('Copied');
  await expect(copy.locator('svg')).toBeVisible();
  await expect(copy).toBeFocused();
  const copiedBox = await copy.boundingBox();
  expect([copiedBox?.width, copiedBox?.height]).toEqual([box?.width, box?.height]);
  await expect(page.locator('body')).toHaveAttribute('data-copied', address);
  await expect(copy).toHaveText('Copy');

  const trigger = page.getByRole('button', { name: 'Delete feed' });
  await trigger.press('Enter');
  const cancel = page.getByRole('button', { name: 'Cancel' });
  await expect(cancel).toBeFocused();
  await cancel.press('Escape');
  await expect(trigger).toBeFocused();
  await trigger.click();
  await cancel.click();
  await expect(trigger).toBeFocused();
  await trigger.click();
  const group = page.getByRole('group', { name: 'Delete feed “Fixture feed 1”?' });
  await group.getByRole('button', { name: 'Delete' }).click();
  await expect(page).toHaveURL(/\/__verify\/text$/);
  await expect(page.getByRole('region', { name: 'My feeds' })).toBeVisible();
  await expect(feed).toHaveCount(0);
});
