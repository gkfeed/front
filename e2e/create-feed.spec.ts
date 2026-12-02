import { expect, test } from '@playwright/test';
import { mockSession } from './mockSession';

const ID = 'UC5TRrMsWLy7flttFTyS-bOA';

test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/list', (route) => route.fulfill({ json: [] }));
  await page.route('**/bff/feed-type?**', (route) => route.fulfill({ json: { type: 'yt', confidence: 1 } }));
  await page.route('**/bff/open-graph?**', (route) => route.fulfill({ json: {
    url: 'https://www.youtube.com/@sendependa_dio_games',
    title: 'Channel title', description: null, image: null, video: null, siteName: 'YouTube', type: null, providerData: null,
  } }));
  await mockSession(page);
});

for (const tab of ['videos', 'shorts', 'streams']) {
  test(`saves a YouTube handle as a permanent channel URL with /${tab}`, async ({ page }) => {
    const saved: unknown[] = [];
    await page.route('**/api/v1/add', async (route) => {
      saved.push(route.request().postDataJSON());
      await route.fulfill({ status: 201, body: '' });
    });
    await page.route('**/bff/youtube-channel?**', async (route) => {
      expect(new URL(route.request().url()).searchParams.get('url'))
        .toBe(`https://www.youtube.com/@sendependa_dio_games/${tab}`);
      await route.fulfill({ json: { channelId: ID, url: `https://www.youtube.com/channel/${ID}/${tab}` } });
    });
    await page.goto('/create');
    await page.getByLabel('URL', { exact: true }).fill(`https://www.youtube.com/@sendependa_dio_games/${tab}`);
    await expect(page.getByRole('button', { name: 'Type YouTube' })).toBeVisible();
    await page.getByLabel('Title', { exact: true }).fill('My games');
    await page.getByRole('button', { name: 'Add feed' }).click();
    await expect(page.getByText('Feed source saved.')).toBeVisible();
    expect(saved).toEqual([{ title: 'My games', type: 'yt', url: `https://www.youtube.com/channel/${ID}/${tab}` }]);
  });
}

test('keeps the form after failed resolution and saves a corrected permanent URL without another lookup', async ({ page }) => {
  const saved: unknown[] = [];
  let resolutions = 0;
  await page.route('**/api/v1/add', async (route) => {
    saved.push(route.request().postDataJSON());
    await route.fulfill({ status: 201, body: '' });
  });
  await page.route('**/bff/youtube-channel?**', async (route) => {
    resolutions += 1;
    await route.fulfill({ status: 502, json: { error: { code: 'upstream_error', message: 'The remote page returned HTTP 404' } } });
  });
  await page.goto('/create');
  const input = 'https://www.youtube.com/@sendependa_dio/videos';
  await page.getByLabel('URL', { exact: true }).fill(input);
  await expect(page.getByRole('button', { name: 'Type YouTube' })).toBeVisible();
  await page.getByLabel('Title', { exact: true }).fill('My games');
  await page.getByRole('button', { name: 'Add feed' }).click();
  await expect(page.getByText('Could not save feed source. Try again.')).toBeVisible();
  await expect(page.getByLabel('URL', { exact: true })).toHaveValue(input);
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('My games');
  expect(saved).toEqual([]);

  const permanent = `https://www.youtube.com/channel/${ID}/videos`;
  await page.getByLabel('URL', { exact: true }).fill(permanent);
  await expect(page.getByRole('button', { name: 'Type YouTube' })).toBeVisible();
  await page.getByRole('button', { name: 'Add feed' }).click();
  await expect(page.getByText('Feed source saved.')).toBeVisible();
  expect(resolutions).toBe(1);
  expect(saved).toEqual([{ title: 'My games', type: 'yt', url: permanent }]);
});

test('detects a SoundCloud tracks URL and saves it without calling the remote detector', async ({ page }) => {
  const url = 'https://soundcloud.com/vgetnyl/tracks';
  const saved: unknown[] = [];
  let detectionRequests = 0;
  await page.route('**/bff/feed-type?**', (route) => {
    detectionRequests += 1;
    return route.fulfill({ status: 503 });
  });
  await page.route('**/bff/open-graph?**', (route) => route.fulfill({ status: 502 }));
  await page.route('**/api/v1/add', async (route) => {
    saved.push(route.request().postDataJSON());
    await route.fulfill({ status: 201, body: '' });
  });

  await page.goto('/create');
  await page.getByLabel('URL', { exact: true }).fill(url);
  await expect(page.getByRole('button', { name: 'Type SoundCloud' })).toBeVisible();
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('vgetnyl');
  await page.getByRole('button', { name: 'Add feed' }).click();
  await expect(page.getByText('Feed source saved.')).toBeVisible();
  expect(saved).toEqual([{ title: 'vgetnyl', type: 'soundcloud', url }]);
  expect(detectionRequests).toBe(0);
});

test('adds a Boosty author and opens a synced video post with empty text', async ({ page, context }) => {
  const url = 'http://www.boosty.to/2hidden/?ref=share';
  const feed = { id: 42, title: '2hidden', type: 'boosty', url };
  const item = {
    id: 90210, feed_id: feed.id, title: 'Public video on Boosty', date: '2026-12-01T12:00:00Z', text: '',
    link: 'https://boosty.to/2hidden/posts/447585f3-52b5-48ac-9f19-e3ed386375a3',
  };
  const saved: unknown[] = [];
  await page.route('**/api/v1/add', async (route) => {
    expect(route.request().method()).toBe('POST');
    saved.push(route.request().postDataJSON());
    await route.fulfill({ json: { created: true, item: feed } });
  });
  await page.route('**/api/v1/list', (route) => route.fulfill({ json: saved.length ? [feed] : [] }));
  await page.route('**/api/v2/items/sync?**', (route) => route.fulfill({ json: {
    items: saved.length ? [item] : [], next_cursor: '', has_more: false, sync_cursor: 'sync',
  } }));
  await page.route('**/api/v2/items/changes?**', (route) => route.fulfill({ json: {
    upserted: [], deleted_ids: [], next_cursor: 'sync', has_more: false,
  } }));
  await page.route('**/bff/open-graph?**', (route) => route.fulfill({ status: 502 }));
  await context.route(item.link, (route) => route.fulfill({ body: 'Boosty post' }));

  await page.goto('/create');
  await page.getByLabel('URL', { exact: true }).fill(url);
  await expect(page.getByRole('button', { name: 'Type Boosty' })).toBeVisible();
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue(feed.title);
  await page.getByRole('button', { name: 'Add feed' }).click();
  await expect(page.getByText('Feed source saved.')).toBeVisible();
  expect(saved).toEqual([{ title: feed.title, type: feed.type, url }]);

  await page.getByRole('link', { name: 'List', exact: true }).click();
  const source = page.getByRole('link', { name: `Open feed ${feed.title}` });
  await expect(source.getByRole('img', { name: 'Boosty feed type' })).toBeVisible();
  await expect(source.getByText(url)).toBeVisible();
  await source.click();
  await expect(page.getByRole('heading', { name: 'Feed source details' })).toBeVisible();

  await page.getByRole('link', { name: 'Reader', exact: true }).click();
  const post = page.getByRole('heading', { name: item.title }).getByRole('link');
  await expect(post).toBeVisible();
  await expect(post).toHaveAttribute('href', item.link);
  const [popup] = await Promise.all([page.waitForEvent('popup'), post.click()]);
  await expect(popup).toHaveURL(item.link);
});
