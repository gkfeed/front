import { expect, test } from '@playwright/test';
import { mockSession } from './mockSession';
import { mockOpenGraphPreview } from './mockReader';

const ID = 'UC5TRrMsWLy7flttFTyS-bOA';

test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/list', (route) => route.fulfill({ json: [] }));
  await page.route('**/bff/feed-type?**', (route) => route.fulfill({ json: { type: 'yt', confidence: 1 } }));
  await mockOpenGraphPreview(page, {
    url: 'https://www.youtube.com/@sendependa_dio_games',
    title: 'Channel title',
    siteName: 'YouTube',
  });
  await mockSession(page);
});

const presets = [
  { title: 'Epic Games Store free games', type: 'epic:freegames', url: 'https://store.epicgames.com/en-US/free-games' },
  { title: 'Liveball', type: 'liveball', url: 'https://liveball.sx/' },
  { title: 'Shiki ongoing', type: 'shiki:ongoing', url: 'https://shikimori.one/' },
];

for (const preset of presets) {
  test(`fills and saves the ${preset.title} preset without a typed URL`, async ({ page }) => {
    const saved: unknown[] = [];
    const lookups: string[] = [];
    await page.route(/\/bff\/(feed-type|open-graph)\?/, (route) => {
      lookups.push(route.request().url());
      return route.fulfill({ status: 503 });
    });
    await page.route('**/api/v1/add', async (route) => {
      expect(route.request().method()).toBe('POST');
      saved.push(route.request().postDataJSON());
      await route.fulfill({ status: 201, body: '' });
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
    await expect(page.getByLabel('Title', { exact: true })).toHaveValue(preset.title);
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
    return route.fulfill({ status: 201, body: '' });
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

test('switches presets and resumes URL detection after replacing the preset link', async ({ page }) => {
  await page.goto('/create');
  const shortcuts = page.getByRole('group', { name: 'Ready-to-add feeds' });
  await shortcuts.getByRole('button', { name: 'Liveball' }).click();
  await shortcuts.getByRole('button', { name: 'Shiki ongoing' }).press('Space');
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('Shiki ongoing');
  await expect(page.getByLabel('URL', { exact: true })).toHaveValue('https://shikimori.one/');

  const url = 'https://www.youtube.com/@sendependa_dio_games';
  await page.getByLabel('URL', { exact: true }).fill(url);
  await expect(page.getByRole('button', { name: 'Type YouTube' })).toBeVisible();
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('Channel title');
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
  await expect(page.getByRole('button', { name: 'Type YouTube' })).toBeVisible();

  await byUrl.press('ArrowLeft');
  await expect(url).toHaveValue('https://liveball.sx/');
  await expect(shortcuts.getByRole('button', { name: 'Liveball' })).toHaveAttribute('aria-pressed', 'true');
  await readyToAdd.press('ArrowRight');
  await expect(url).toHaveValue(manualUrl);
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('Channel title');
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
    await page.getByText('By URL', { exact: true }).click();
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
  await page.getByText('By URL', { exact: true }).click();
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
  await page.getByText('By URL', { exact: true }).click();
  await page.getByLabel('URL', { exact: true }).fill(url);
  await expect(page.getByRole('button', { name: 'Type SoundCloud' })).toBeVisible();
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('vgetnyl');
  await page.getByRole('button', { name: 'Add feed' }).click();
  await expect(page.getByText('Feed source saved.')).toBeVisible();
  expect(saved).toEqual([{ title: 'vgetnyl', type: 'soundcloud', url }]);
  expect(detectionRequests).toBe(0);
});
