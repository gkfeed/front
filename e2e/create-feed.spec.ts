import { expect, test, type Page, type Route } from '@playwright/test';
import { mockSession } from './mockSession';

const url = 'https://instagram.com/Example/?source=shared';
const posts = { id: 1, userid: 1, title: 'Original name', type: 'inst', url: 'https://www.instagram.com/example' };
const stories = { ...posts, id: 2, type: 'stories' };
const channelId = 'UC5TRrMsWLy7flttFTyS-bOA';

async function openCreator(page: Page, create: (route: Route) => Promise<void>) {
  const requests: string[] = [];
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    requests.push(`${route.request().method()} ${path}`);
    if (path === '/api/v1/list') return route.fulfill({ json: [] });
    if (path === '/api/v2/feeds') return create(route);
    return route.fulfill({ status: 500, json: { error: 'Unexpected API request' } });
  });
  await page.route('**/bff/**', async (route) => {
    requests.push(new URL(route.request().url()).pathname);
    await route.fulfill({ status: 500, json: { error: 'Unexpected metadata lookup' } });
  });
  await mockSession(page);
  await page.goto('/create');
  await expect(page.getByRole('button', { name: 'Add feed' })).toBeVisible();
  requests.length = 0;
  return requests;
}

test('URL-only Instagram creation accepts two results with one request and no metadata lookup', async ({ page }) => {
  const bodies: unknown[] = [];
  const requests = await openCreator(page, async (route) => {
    bodies.push(route.request().postDataJSON());
    expect(route.request().headers().authorization).toBeUndefined();
    await route.fulfill({ json: { results: [{ created: true, item: posts }, { created: true, item: stories }] } });
  });
  await page.getByLabel('URL', { exact: true }).fill(url);
  await page.getByRole('button', { name: 'Add feed' }).click();
  await expect(page.getByText('Feed source saved.')).toBeVisible();
  expect(bodies).toEqual([{ url }]);
  expect(requests).toEqual(['POST /api/v2/feeds']);
});

test('manual Instagram selection preserves the title and sends both types atomically', async ({ page }) => {
  const bodies: unknown[] = [];
  const requests = await openCreator(page, async (route) => {
    bodies.push(route.request().postDataJSON());
    await route.fulfill({ json: { results: [{ created: false, item: posts }, { created: true, item: stories }] } });
  });
  await page.getByLabel('Title (optional)').fill('  My title  ');
  await page.getByRole('button', { name: 'Type Automatic' }).click();
  await expect(page.getByRole('radio', { name: 'Author.Today' })).toHaveCount(0);
  await page.getByText('Instagram posts and stories', { exact: true }).click();
  await page.getByLabel('URL', { exact: true }).fill(url);
  await page.getByRole('button', { name: 'Add feed' }).click();
  await expect(page.getByText('Feed source saved.')).toBeVisible();
  expect(bodies).toEqual([{ url, title: 'My title', types: ['inst', 'stories'] }]);
  expect(requests).toEqual(['POST /api/v2/feeds']);
});

test('a malformed response keeps input for a retry returning an existing resource', async ({ page }) => {
  const bodies: unknown[] = [];
  const requests = await openCreator(page, async (route) => {
    bodies.push(route.request().postDataJSON());
    await route.fulfill({ json: bodies.length === 1 ? {} : { results: [{ created: false, item: posts }] } });
  });
  await page.getByLabel('URL', { exact: true }).fill(url);
  await page.getByRole('button', { name: 'Add feed' }).click();
  await expect(page.getByRole('alert')).toHaveText('Could not save feed source. Try again.');
  await expect(page.getByLabel('URL', { exact: true })).toHaveValue(url);
  await page.getByRole('button', { name: 'Add feed' }).click();
  await expect(page.getByText('Feed source saved.')).toBeVisible();
  expect(bodies).toEqual([{ url }, { url }]);
  expect(requests).toEqual(['POST /api/v2/feeds', 'POST /api/v2/feeds']);
});

test('type_required allows retry with one explicit Instagram type and no title', async ({ page }) => {
  const bodies: unknown[] = [];
  const requests = await openCreator(page, async (route) => {
    bodies.push(route.request().postDataJSON());
    await route.fulfill(bodies.length === 1
      ? { status: 422, json: { error: { code: 'type_required', message: 'Specify type or types explicitly' } } }
      : { json: { results: [{ created: true, item: posts }] } });
  });
  await page.getByLabel('URL', { exact: true }).fill(url);
  await page.getByRole('button', { name: 'Add feed' }).click();
  await expect(page.getByRole('alert')).toHaveText('Could not determine the feed type. Select a type and try again.');
  await page.getByRole('button', { name: 'Type Automatic' }).click();
  await page.getByText('Instagram', { exact: true }).click();
  await expect(page.getByLabel('URL', { exact: true })).toHaveValue(url);
  await page.getByRole('button', { name: 'Add feed' }).click();
  await expect(page.getByText('Feed source saved.')).toBeVisible();
  expect(bodies).toEqual([{ url }, { url, type: 'inst' }]);
  expect(requests).toEqual(['POST /api/v2/feeds', 'POST /api/v2/feeds']);
});

for (const tab of ['videos', 'shorts', 'streams']) {
  test(`passes a YouTube handle and /${tab} tab to the v2 API`, async ({ page }) => {
    const input = `https://www.youtube.com/@sendependa_dio_games/${tab}?si=shared`;
    const permanent = `https://www.youtube.com/channel/${channelId}/${tab}`;
    const bodies: unknown[] = [];
    const requests = await openCreator(page, async (route) => {
      bodies.push(route.request().postDataJSON());
      await route.fulfill({ json: { results: [{
        created: true,
        item: { id: 3, userid: 1, title: 'My games', type: 'yt', url: permanent },
      }] } });
    });
    await page.getByLabel('URL', { exact: true }).fill(input);
    await page.getByLabel('Title (optional)').fill('My games');
    await page.getByRole('button', { name: 'Type Automatic' }).click();
    await page.getByText('YouTube', { exact: true }).click();
    await page.getByRole('button', { name: 'Add feed' }).click();
    await expect(page.getByText('Feed source saved.')).toBeVisible();
    expect(bodies).toEqual([{ url: input, title: 'My games', type: 'yt' }]);
    expect(requests).toEqual(['POST /api/v2/feeds']);
  });
}

test('retains the YouTube title and type after a resolution error and saves a corrected URL', async ({ page }) => {
  const input = 'https://www.youtube.com/@sendependa_dio/videos';
  const permanent = `https://www.youtube.com/channel/${channelId}/videos`;
  const bodies: unknown[] = [];
  const requests = await openCreator(page, async (route) => {
    bodies.push(route.request().postDataJSON());
    if (bodies.length === 1) {
      await route.fulfill({ status: 502, json: {
        error: { code: 'youtube_channel_unresolved', message: 'YouTube channel could not be resolved' },
      } });
      return;
    }
    await route.fulfill({ json: { results: [{
      created: true,
      item: { id: 3, userid: 1, title: 'My games', type: 'yt', url: permanent },
    }] } });
  });
  await page.getByLabel('URL', { exact: true }).fill(input);
  await page.getByLabel('Title (optional)').fill('My games');
  await page.getByRole('button', { name: 'Type Automatic' }).click();
  await page.getByText('YouTube', { exact: true }).click();
  await page.getByRole('button', { name: 'Add feed' }).click();
  await expect(page.getByRole('alert')).toHaveText('Could not save feed source. Try again.');
  await expect(page.getByLabel('URL', { exact: true })).toHaveValue(input);
  await expect(page.getByLabel('Title (optional)')).toHaveValue('My games');

  await page.getByLabel('URL', { exact: true }).fill(permanent);
  await page.getByRole('button', { name: 'Add feed' }).click();
  await expect(page.getByText('Feed source saved.')).toBeVisible();
  expect(bodies).toEqual([
    { url: input, title: 'My games', type: 'yt' },
    { url: permanent, title: 'My games', type: 'yt' },
  ]);
  expect(requests).toEqual(['POST /api/v2/feeds', 'POST /api/v2/feeds']);
});
