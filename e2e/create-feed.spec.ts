import { expect, test, type Page, type Route } from '@playwright/test';
import { mockSession } from './mockSession';

const url = 'https://instagram.com/Example/?source=shared';
const posts = { id: 1, userid: 1, title: 'Original name', type: 'inst', url: 'https://www.instagram.com/example' };
const stories = { ...posts, id: 2, type: 'stories' };
const channelId = 'UC5TRrMsWLy7flttFTyS-bOA';

test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/list', (route) => route.fulfill({ json: [] }));
  await mockSession(page);
});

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
  await page.getByText('By URL', { exact: true }).click();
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

const presets = [
  { title: 'Epic Games Store free games', type: 'epic:freegames', url: 'https://store.epicgames.com/en-US/free-games' },
  { title: 'Liveball', type: 'liveball', url: 'https://liveball.sx/' },
  { title: 'Shiki ongoing', type: 'shiki:ongoing', url: 'https://shikimori.one/' },
];

for (const preset of presets) {
  const path = preset.type === 'shiki:ongoing' ? '/api/v2/feeds' : '/api/v1/add';
  test(`fills and saves the ${preset.title} preset without a typed URL`, async ({ page }) => {
    const saved: unknown[] = [];
    const lookups: string[] = [];
    await page.route(/\/bff\/(feed-type|open-graph)\?/, (route) => {
      lookups.push(route.request().url());
      return route.fulfill({ status: 503 });
    });
    await page.route(`**${path}`, async (route) => {
      expect(route.request().method()).toBe('POST');
      saved.push(route.request().postDataJSON());
      const result = { created: true, item: { ...preset, id: 1, userid: 1 } };
      await route.fulfill({ json: path === '/api/v2/feeds' ? { results: [result] } : result });
    });
    await page.clock.install();
    await page.goto('/create');

    const url = page.getByLabel('URL', { exact: true });
    await expect(url).toHaveCount(0);
    const shortcuts = page.getByRole('group', { name: 'Ready-to-add feeds' });
    const shortcut = shortcuts.getByRole('button', { name: preset.title, exact: true });
    await expect(shortcut).toBeEnabled();
    await shortcut.press('Enter');
    await expect(url).toHaveValue(preset.url);
    await expect(page.getByLabel('Title (optional)')).toHaveValue(preset.title);
    await expect(page.getByRole('button', { name: `Type ${preset.title}`, exact: true })).toBeVisible();
    await page.clock.runFor(600);
    expect(lookups).toEqual([]);
    expect(saved).toEqual([]);

    await page.getByRole('button', { name: 'Add feed' }).click();
    await expect(page.getByText('Feed source saved.')).toBeVisible();
    await expect(shortcuts.getByRole('button', { name: `${preset.title}, already added`, exact: true })).toBeDisabled();
    await expect(url).toHaveCount(0);
    expect(saved).toEqual([preset]);
  });
}

test('marks existing presets even when their titles or URLs differ', async ({ page }) => {
  await page.route('**/api/v1/list', (route) => route.fulfill({ json: [
    { id: 1, title: 'My matches', type: 'liveball', url: 'https://liveball.sx' },
    { id: 2, title: 'My anime', type: 'shiki:ongoing', url: 'https://shikimori.io/#ongoing' },
    { id: 3, title: 'Shop updates', type: 'web', url: presets[0].url },
  ] }));
  await page.goto('/create');

  const shortcuts = page.getByRole('group', { name: 'Ready-to-add feeds' });
  await expect(shortcuts.getByRole('button', { name: 'Liveball, already added', exact: true })).toBeDisabled();
  await expect(shortcuts.getByRole('button', { name: 'Shiki ongoing, already added', exact: true })).toBeDisabled();
  await expect(shortcuts.getByRole('button', { name: presets[0].title, exact: true })).toBeEnabled();
  await expect(page.getByLabel('URL', { exact: true })).toHaveCount(0);
});

test('skips saving a preset added after the page opened', async ({ page }) => {
  const preset = presets[0];
  const existing: Array<typeof preset & { id: number }> = [];
  let submissions = 0;
  await page.route('**/api/v1/list', (route) => route.fulfill({ json: existing }));
  await page.route('**/api/v1/add', (route) => {
    submissions += 1;
    return route.fulfill({ json: { created: true, item: { ...preset, id: 2, userid: 1 } } });
  });
  await page.goto('/create');

  const shortcuts = page.getByRole('group', { name: 'Ready-to-add feeds' });
  await shortcuts.getByRole('button', { name: preset.title, exact: true }).click();
  existing.push({ ...preset, id: 1 });
  await page.getByRole('button', { name: 'Add feed' }).click();

  await expect(shortcuts.getByRole('button', { name: `${preset.title}, already added`, exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Add feed' })).toBeDisabled();
  await page.getByText('By URL', { exact: true }).click();
  await page.getByLabel('URL', { exact: true }).fill(preset.url);
  await expect(page.getByRole('button', { name: 'Add feed' })).toBeDisabled();
  expect(submissions).toBe(0);
});

test('switches presets and restores automatic type selection after replacing the preset link', async ({ page }) => {
  await page.goto('/create');
  const shortcuts = page.getByRole('group', { name: 'Ready-to-add feeds' });
  await shortcuts.getByRole('button', { name: 'Liveball' }).click();
  await shortcuts.getByRole('button', { name: 'Shiki ongoing' }).press('Space');
  await expect(page.getByLabel('Title (optional)')).toHaveValue('Shiki ongoing');
  await expect(page.getByLabel('URL', { exact: true })).toHaveValue('https://shikimori.one/');

  const url = 'https://www.youtube.com/@sendependa_dio_games';
  await page.getByLabel('URL', { exact: true }).fill(url);
  await expect(page.getByRole('button', { name: 'Type Automatic' })).toBeVisible();
  await expect(page.getByLabel('Title (optional)')).toBeEmpty();
});

test('switches modes with the keyboard and keeps each draft', async ({ page }) => {
  await page.goto('/create');
  const readyToAdd = page.getByRole('radio', { name: 'Ready-to-add feed' });
  const byUrl = page.getByRole('radio', { name: 'By URL' });
  const shortcuts = page.getByRole('group', { name: 'Ready-to-add feeds' });
  const url = page.getByLabel('URL', { exact: true });
  await expect(readyToAdd).toBeChecked();
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(0);

  await shortcuts.getByRole('button', { name: 'Liveball' }).click();
  await readyToAdd.press('ArrowRight');
  await expect(byUrl).toBeChecked();
  await expect(shortcuts).toHaveCount(0);
  await expect(url).toBeEmpty();
  const manualUrl = 'https://www.youtube.com/@sendependa_dio_games';
  await url.fill(manualUrl);
  await expect(page.getByRole('button', { name: 'Type Automatic' })).toBeVisible();

  await byUrl.press('ArrowLeft');
  await expect(url).toHaveValue('https://liveball.sx/');
  await expect(shortcuts.getByRole('button', { name: 'Liveball' })).toHaveAttribute('aria-pressed', 'true');
  await readyToAdd.press('ArrowRight');
  await expect(url).toHaveValue(manualUrl);
  await expect(page.getByLabel('Title (optional)')).toBeEmpty();
});
