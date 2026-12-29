import { expect, test } from '@playwright/test';

import { measureBox, mockNoItemChanges } from './mockReader';
import { mockSession } from './mockSession';

const INBOX = { id: 2, userid: 1, title: 'Inbox', type: 'inbox', url: '' };
const DELIVERED = {
  id: 20, feed_id: 2, link: 'https://example.com/received', title: 'Received story', text: '<p>Body</p>',
  delivery: { delivery_id: 'delivery', sender_user_id: 42, note: 'Read this first', created_at: '2026-12-20T09:30:00Z' },
};

test.beforeEach(async ({ page }) => {
  await page.route('**/bff/**', (route) => route.fulfill({ status: 500, json: {} }));
  await mockSession(page);
});

test('adds an Inbox explicitly and shows the ID to give to senders', async ({ page }) => {
  const feeds: unknown[] = [];
  const created: unknown[] = [];
  await page.route('**/api/v1/list', (route) => route.fulfill({ json: feeds }));
  await page.route('**/api/v1/add', (route) => {
    created.push(route.request().postDataJSON());
    feeds.push(INBOX);
    return route.fulfill({ json: { created: true, item: INBOX } });
  });

  await page.goto('/create');
  await page.getByRole('button', { name: 'Inbox', exact: true }).click();
  await expect(page.getByLabel('URL', { exact: true })).toHaveCount(0);
  expect(created).toEqual([]);
  await page.getByRole('button', { name: 'Add feed' }).click();
  await expect(page.getByText('Feed source saved.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Inbox, already added' })).toBeDisabled();
  expect(created).toEqual([{ type: 'inbox', title: 'Inbox', url: '' }]);

  await page.getByRole('link', { name: 'List', exact: true }).click();
  await page.getByRole('link', { name: 'Open feed Inbox' }).click();
  await expect(page.getByText('Your user ID: 1')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(0);
});

for (const viewport of [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) {
  test(`shows, forwards and deletes a received item at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const shares: Array<{ key: string | undefined; body: unknown }> = [];
    const deleted: string[] = [];
    let items = [DELIVERED];
    await page.route('**/api/v1/list', (route) => route.fulfill({ json: [INBOX] }));
    await page.route('**/api/v2/items/sync?**', (route) => route.fulfill({
      json: { items, next_cursor: '', has_more: false, sync_cursor: 'sync' },
    }));
    await mockNoItemChanges(page);
    await page.route('**/api/v1/items/*', (route) => {
      deleted.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`);
      items = [];
      return route.fulfill({ json: {} });
    });
    await page.route('**/api/v1/shares', (route) => {
      shares.push({ key: route.request().headers()['idempotency-key'], body: route.request().postDataJSON() });
      return shares.length === 1 ? route.abort() : route.fulfill({ status: 201, json: {} });
    });

    await page.goto('/reader?view=review');
    const delivery = page.getByRole('group', { name: 'Sender and note' });
    await expect(delivery).toContainText('From user #42');
    await expect(delivery).toContainText('Read this first');

    await page.getByRole('button', { name: 'Send item to a user' }).click();
    const dialog = page.getByRole('dialog', { name: 'Send item' });
    await dialog.getByLabel('Recipient user ID').fill('7');
    // Reader shortcuts must not act on the item behind the dialog.
    const note = dialog.getByLabel('Note (optional)');
    const sendButton = dialog.getByRole('button', { name: 'Send', exact: true });
    const counter = dialog.getByText(/of 500 characters/);
    await note.fill('x'.repeat(400));
    await expect(counter).toHaveCount(0);
    const sendBox = await measureBox(sendButton);
    await note.press('End');
    await note.press('x');
    await expect(counter).toHaveText('401 of 500 characters');
    expect(await measureBox(sendButton)).toEqual(sendBox);
    await note.fill('');
    await note.pressSequentially('add');
    await dialog.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(dialog.getByRole('alert')).toHaveText('Could not send the item. Try again.');
    await expect(dialog.getByLabel('Recipient user ID')).toBeFocused();
    await dialog.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(dialog.getByRole('status')).toContainText('Sent to user #7.');
    expect(shares[0]?.key).toBeTruthy();
    expect(shares[1]).toEqual(shares[0]);
    expect(shares[0]?.body).toEqual({ item_id: 20, recipient_user_id: 7, note: 'add' });
    await dialog.getByRole('button', { name: 'Done' }).click();

    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(delivery).toHaveCount(0);
    expect(deleted).toEqual(['DELETE /api/v1/items/20']);
  });
}

test('hides sending and the Inbox shortcut when Inbox is off, but keeps received items', async ({ page }) => {
  await page.route('**/api/v1/list', (route) => route.fulfill({ json: [INBOX] }));
  await page.route('**/api/v2/items/sync?**', (route) => route.fulfill({
    json: { items: [DELIVERED], next_cursor: '', has_more: false, sync_cursor: 'sync' },
  }));
  await mockNoItemChanges(page);
  const send = page.getByRole('button', { name: 'Send item to a user' });
  const delivery = page.getByRole('group', { name: 'Sender and note' });

  await page.goto('/reader?view=review');
  await expect(send).toBeVisible();
  await page.goto('/settings');
  const setting = page.getByRole('switch', { name: 'Inbox and sending' });
  await setting.uncheck();

  for (const view of ['review', 'scroll']) {
    await page.goto(`/reader?view=${view}`);
    await expect(delivery).toContainText('Read this first');
    await expect(send).toHaveCount(0);
  }
  await page.goto('/create');
  const shortcuts = page.getByRole('group', { name: 'Ready-to-add feeds' });
  await expect(shortcuts.getByRole('button', { name: 'Shiki ongoing', exact: true })).toBeVisible();
  await expect(shortcuts.getByRole('button', { name: /Inbox/ })).toHaveCount(0);

  await page.goto('/settings');
  await setting.check();
  await page.goto('/reader?view=review');
  await expect(send).toBeVisible();
});
