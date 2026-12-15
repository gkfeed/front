import { expect, test } from '@playwright/test';
import { mockSession } from './mockSession';
import { mockItemSnapshot, mockNoItemChanges } from './mockReader';

for (const type of ['rezka', 'rezka:collection']) {
  test(`${type} Keep preserves the selected episode across rounds and reloads`, async ({ page }) => {
    let addEpisode = false;
    const item = (id: number, feedId: number, title: string) => ({
      id, feed_id: feedId, link: `https://example.com/episode/${id}`, title, text: '',
    });
    await page.route('**/api/v1/list', (route) => route.fulfill({ json: [
      { id: 5, title: 'Series', type, url: 'https://hdrezka.me/series/story.html' },
      { id: 6, title: 'Other source', type: 'web', url: 'https://example.com' },
    ] }));
    await mockItemSnapshot(page, [item(14, 5, 'Selected episode'), item(13, 5, 'Next episode'), item(12, 6, 'Other story')], 'initial');
    await page.route('**/api/v2/items/changes?**', (route) => route.fulfill({ json: {
      upserted: addEpisode ? [item(15, 5, 'New episode')] : [],
      deleted_ids: [], next_cursor: 'latest', has_more: false,
    } }));
    await mockSession(page);

    await page.goto('/reader');
    await expect(page.getByRole('heading', { name: 'Selected episode' })).toBeVisible();
    await page.getByRole('button', { name: /keep/i }).click();
    await expect(page.getByRole('heading', { name: 'Other story' })).toBeVisible();
    await page.getByRole('button', { name: /keep/i }).click();

    await expect(page.getByRole('heading', { name: 'Selected episode' })).toBeVisible();
    addEpisode = true;
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Selected episode' })).toBeVisible();
    await page.getByRole('button', { name: /keep/i }).click();
    await expect(page.getByRole('heading', { name: 'Other story' })).toBeVisible();
    await page.getByRole('button', { name: /keep/i }).click();
    await expect(page.getByRole('heading', { name: 'You’ve reviewed everything' })).toBeVisible();
    await page.getByRole('button', { name: 'Reset kept items' }).click();
    await expect(page.getByRole('heading', { name: 'New episode' })).toBeVisible();
  });
}

test('quick Delete advances without waiting for a later page or the delete response', async ({ page }) => {
  const item = (id: number, feedId: number) => ({
    id, feed_id: feedId, title: `Story ${id}`, link: `https://example.com/${id}`, text: '',
  });
  let release!: () => void;
  const nextPage = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/api/v1/list', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/v1/items/*', async (route) => {
    await nextPage;
    await route.fulfill({ json: {} });
  });
  await page.route('**/api/v2/items/sync?**', async (route) => {
    const later = new URL(route.request().url()).searchParams.has('cursor');
    if (later) await nextPage;
    await route.fulfill({ json: {
      items: later ? [item(10, 1)] : [item(30, 1), item(20, 2)],
      next_cursor: later ? '' : 'next', has_more: !later, sync_cursor: 'sync',
    } });
  });
  await mockNoItemChanges(page);
  await mockSession(page);
  await page.goto('/reader');
  await expect(page.getByRole('heading', { name: 'Story 30' })).toBeVisible();
  await page.keyboard.press('d');
  await expect(page.getByRole('heading', { name: 'Story 20' })).toBeVisible();
  release();
  await expect(page.getByText('2 remaining', { exact: true })).toBeVisible();
  await page.keyboard.press('d');
  await expect(page.getByRole('heading', { name: 'Story 10' })).toBeVisible();
});
