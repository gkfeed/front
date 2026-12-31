import { expect, test, type Page, type Route } from '@playwright/test';
import { mockItemSnapshot, mockNoItemChanges, mockOpenGraphPreview, mockSolidImage } from './mockReader';
import { mockSession } from './mockSession';

const url = 'https://instagram.com/Example/?source=shared';
const posts = { id: 1, userid: 1, title: 'Original name', type: 'inst', url: 'https://www.instagram.com/example' };
const stories = { ...posts, id: 2, type: 'stories' };
const channelId = 'UC5TRrMsWLy7flttFTyS-bOA';

test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/list', (route) => route.fulfill({ json: [] }));
  await mockSession(page);
});

async function addFeed(page: Page) {
  await page.getByRole('button', { name: 'Add feed' }).click();
  await expect(page.getByText('Feed source saved.')).toBeVisible();
}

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

test('searches sorted platforms without losing automatic detection or submitting the form', async ({ page }) => {
  const requests = await openCreator(page, (route) => route.abort());
  await page.getByText('Additional settings').click();
  const trigger = page.getByRole('button', { name: 'Type Automatic' });
  await trigger.press('Enter');
  await page.keyboard.press('Tab');
  const search = page.getByRole('searchbox', { name: 'Search platforms' });
  await expect(search).toBeFocused();
  const group = page.getByRole('radiogroup', { name: 'Type' });
  const labels = await group.locator('label').allTextContents();
  expect(labels[0]).toBe('Automatic');
  expect(labels.slice(1)).toEqual(labels.slice(1).sort((a, b) => a.localeCompare(b, 'en')));
  await expect(group.locator('svg')).toHaveCount(labels.length);

  const automatic = group.getByText('Automatic', { exact: true });
  const position = await automatic.boundingBox();
  await group.getByText('YummyAnime').scrollIntoViewIfNeeded();
  expect(await automatic.boundingBox()).toEqual(position);
  await search.fill('no such platform');
  await expect(group.getByRole('status')).toHaveText('No platforms found');
  await expect(group.getByRole('radio', { name: 'Automatic' })).toBeChecked();
  await search.press('Enter');
  await expect(search).toBeFocused();
  await search.fill(' STOries ');
  await expect(group.getByRole('radio')).toHaveCount(3);
  await search.press('ArrowDown');
  await expect(group.getByRole('radio', { name: 'Instagram posts and stories' })).toBeFocused();
  await page.keyboard.press('Enter');
  const selected = page.getByRole('button', { name: 'Type Instagram posts and stories' });
  await expect(selected).toBeFocused();
  await selected.click();
  await expect(search).toBeEmpty();
  await search.fill('vk');
  await search.press('Escape');
  await expect(selected).toBeFocused();
  expect(requests).toEqual([]);
});

test('pastes only on request and keeps settings across toggles', async ({ page }) => {
  await page.addInitScript((link) => {
    let reads = 0;
    Object.defineProperty(navigator, 'clipboard', {
      value: { readText: async () => ++reads === 1 ? `  ${link}  ` : '' },
    });
  }, url);
  const requests = await openCreator(page, (route) => route.abort());
  const link = page.getByLabel('Link', { exact: true });
  const settings = page.getByText('Additional settings');
  const title = page.getByLabel('Title (optional)');
  await expect(title).toBeHidden();
  await expect(link).toBeEmpty();
  await page.getByRole('button', { name: 'Paste from clipboard' }).press('Enter');
  await expect(link).toHaveValue(url);
  await expect(link).toBeFocused();
  await settings.click();
  await title.fill('Photography');
  await page.getByRole('button', { name: 'Type Automatic' }).click();
  await page.getByText('Instagram stories', { exact: true }).click();
  await settings.click();
  await expect(title).toBeHidden();
  await settings.click();
  await expect(title).toHaveValue('Photography');
  await expect(page.getByRole('button', { name: 'Type Instagram stories' })).toBeVisible();
  expect(requests).toEqual([]);
});

for (const state of ['denied', 'unavailable']) {
  test(`keeps manual entry usable when clipboard access is ${state}`, async ({ page }) => {
    await page.addInitScript((state) => {
      Object.defineProperty(navigator, 'clipboard', {
        value: state === 'denied' ? { readText: async () => { throw new DOMException('Denied', 'NotAllowedError'); } } : undefined,
      });
    }, state);
    await openCreator(page, (route) => route.abort());
    const link = page.getByLabel('Link', { exact: true });
    await link.fill('draft');
    await page.getByRole('button', { name: 'Paste from clipboard' }).click();
    const hint = page.getByText('Could not read the clipboard. Paste the link manually.');
    await expect(hint).toBeVisible();
    await expect(link).toBeFocused();
    await expect(link).toHaveValue('draft');
    await link.fill(url);
    await expect(hint).toBeHidden();
    await expect(link).toHaveValue(url);
  });
}

test('detects Twitch channels, respects manual overrides and submits the detected type', async ({ page }) => {
  const channel = 'https://www.twitch.tv/xqc';
  const bodies: unknown[] = [];
  const requests = await openCreator(page, async (route) => {
    bodies.push(route.request().postDataJSON());
    const item = { ...posts, title: 'xqc', type: 'twitch', url: channel };
    await route.fulfill({ json: { results: [{ created: true, item }] } });
  });
  await mockOpenGraphPreview(page, { url: channel, title: 'xQc - Twitch' });
  await page.getByText('Additional settings').click();
  const title = page.getByLabel('Title (optional)');
  const lookups: string[] = [];
  await page.route('**/bff/feed-type?*', async (route) => {
    const params = new URL(route.request().url()).searchParams;
    lookups.push(params.get('url')!);
    await route.fulfill({ json: { type: 'twitch', confidence: 0.91 } });
  });
  const input = page.getByLabel('Link', { exact: true });
  const twitch = page.getByRole('button', { name: 'Type Twitch' });
  await input.fill(channel);
  await expect(twitch).toBeVisible();
  await expect(title).toHaveValue('xQc - Twitch');
  await input.clear();
  await expect(title).toBeEmpty();
  await expect(page.getByRole('button', { name: 'Type Automatic' })).toBeVisible();
  await input.fill(channel);
  await expect(twitch).toBeVisible();
  await twitch.click();
  await page.getByText('Web', { exact: true }).click();
  await input.fill('https://twitch.tv/xqc/?ref=share');
  await page.getByRole('button', { name: 'Type Web' }).click();
  await input.fill(channel);
  await page.getByText('Automatic', { exact: true }).click();
  await expect(twitch).toBeVisible();
  await expect(title).toHaveValue('xQc - Twitch');
  expect(lookups).toEqual([channel, channel, channel]);
  await addFeed(page);
  expect(bodies).toEqual([{ url: channel, type: 'twitch', title: 'xQc - Twitch' }]);
  expect(requests).toEqual(['POST /api/v2/feeds']);
});

test('falls back to a URL title and preserves manual edits across URL changes', async ({ page }) => {
  await openCreator(page, (route) => route.abort());
  await mockOpenGraphPreview(page, { url: 'https://example.com/product-updates' });
  await page.getByText('Additional settings').click();
  const input = page.getByLabel('Link', { exact: true });
  const title = page.getByLabel('Title (optional)');
  await input.fill('https://example.com/product-updates');
  await expect(title).toHaveValue('Product updates');
  await input.fill(url);
  await expect(title).toHaveValue('Example');
  await title.fill('My feed');
  const lookup = page.waitForRequest('**/bff/feed-type?*');
  await input.fill('https://example.com/another');
  await lookup;
  await expect(title).toHaveValue('My feed');
});

test('keeps a title typed while the preview is loading', async ({ page }) => {
  await openCreator(page, (route) => route.abort());
  await page.getByText('Additional settings').click();
  const title = page.getByLabel('Title (optional)');
  const source = 'https://example.com/updates';
  await mockOpenGraphPreview(page, { url: source, title: 'Late title' });
  await page.route('**/bff/open-graph?**', async (route) => {
    await title.fill('My title');
    await route.fallback();
  });
  await page.getByLabel('Link', { exact: true }).fill(source);
  await expect(title).toHaveValue('My title');
  await page.waitForRequest((request) => new URL(request.url()).searchParams.get('title') === 'My title');
  await expect(title).toHaveValue('My title');
});

test('URL-only Instagram creation accepts two results with one request and no metadata lookup', async ({ page }) => {
  const bodies: unknown[] = [];
  const requests = await openCreator(page, async (route) => {
    bodies.push(route.request().postDataJSON());
    expect(route.request().headers().authorization).toBeUndefined();
    await route.fulfill({ json: { results: [{ created: true, item: posts }, { created: true, item: stories }] } });
  });
  await page.getByLabel('Link', { exact: true }).fill(url);
  await addFeed(page);
  expect(bodies).toEqual([{ url }]);
  expect(requests).toEqual(['POST /api/v2/feeds']);
});

test('manual Instagram selection preserves the title and sends both types atomically', async ({ page }) => {
  const bodies: unknown[] = [];
  const requests = await openCreator(page, async (route) => {
    bodies.push(route.request().postDataJSON());
    await route.fulfill({ json: { results: [{ created: false, item: posts }, { created: true, item: stories }] } });
  });
  await page.getByText('Additional settings').click();
  await page.getByLabel('Title (optional)').fill('  My title  ');
  await page.getByRole('button', { name: 'Type Automatic' }).click();
  await expect(page.getByRole('radio', { name: 'Author.Today' })).toHaveCount(0);
  await page.getByText('Instagram posts and stories', { exact: true }).click();
  await page.getByLabel('Link', { exact: true }).fill(url);
  await addFeed(page);
  expect(bodies).toEqual([{ url, title: 'My title', types: ['inst', 'stories'] }]);
  expect(requests).toEqual(['POST /api/v2/feeds']);
});

test('a malformed response keeps input for a retry returning an existing resource', async ({ page }) => {
  const bodies: unknown[] = [];
  const requests = await openCreator(page, async (route) => {
    bodies.push(route.request().postDataJSON());
    await route.fulfill({ json: bodies.length === 1 ? {} : { results: [{ created: false, item: posts }] } });
  });
  await page.getByLabel('Link', { exact: true }).fill(url);
  await page.getByRole('button', { name: 'Add feed' }).click();
  await expect(page.getByRole('alert')).toHaveText('Could not save feed source. Try again.');
  await expect(page.getByLabel('Link', { exact: true })).toHaveValue(url);
  await addFeed(page);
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
  await page.getByLabel('Link', { exact: true }).fill(url);
  await page.getByRole('button', { name: 'Add feed' }).click();
  await expect(page.getByRole('alert')).toHaveText('Could not determine the feed type. Select a type and try again.');
  await page.getByRole('button', { name: 'Type Automatic' }).click();
  await page.getByText('Instagram', { exact: true }).click();
  await expect(page.getByLabel('Link', { exact: true })).toHaveValue(url);
  await addFeed(page);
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
    await page.getByLabel('Link', { exact: true }).fill(input);
    await page.getByText('Additional settings').click();
    await page.getByLabel('Title (optional)').fill('My games');
    await page.getByRole('button', { name: 'Type Automatic' }).click();
    await page.getByText('YouTube', { exact: true }).click();
    await addFeed(page);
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
  await page.getByLabel('Link', { exact: true }).fill(input);
  await page.getByText('Additional settings').click();
  await page.getByLabel('Title (optional)').fill('My games');
  await page.getByRole('button', { name: 'Type Automatic' }).click();
  await page.getByText('YouTube', { exact: true }).click();
  await page.getByRole('button', { name: 'Add feed' }).click();
  await expect(page.getByRole('alert')).toHaveText('Could not save feed source. Try again.');
  await expect(page.getByLabel('Link', { exact: true })).toHaveValue(input);
  await expect(page.getByLabel('Title (optional)')).toHaveValue('My games');

  await page.getByLabel('Link', { exact: true }).fill(permanent);
  await addFeed(page);
  expect(bodies).toEqual([
    { url: input, title: 'My games', type: 'yt' },
    { url: permanent, title: 'My games', type: 'yt' },
  ]);
  expect(requests).toEqual(['POST /api/v2/feeds', 'POST /api/v2/feeds']);
});

const preset = { title: 'Shiki ongoing', type: 'shiki:ongoing', url: 'https://shikimori.one/' };

test(`fills and saves the ${preset.title} preset without a typed URL`, async ({ page }) => {
  const saved: unknown[] = [];
  const lookups: string[] = [];
  await page.route(/\/bff\/(feed-type|open-graph)\?/, (route) => {
    lookups.push(route.request().url());
    return route.fulfill({ status: 503 });
  });
  await page.route('**/api/v2/feeds', async (route) => {
    expect(route.request().method()).toBe('POST');
    saved.push(route.request().postDataJSON());
    const result = { created: true, item: { ...preset, id: 1, userid: 1 } };
    await route.fulfill({ json: { results: [result] } });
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

  await addFeed(page);
  await expect(shortcuts.getByRole('button', { name: `${preset.title}, already added`, exact: true })).toBeDisabled();
  await expect(shortcuts.locator('.creator__preset-status', { hasText: /^Already added$/ }).first().locator('svg')).toBeVisible();
  await expect(url).toHaveCount(0);
  expect(saved).toEqual([preset]);
});

test('shows only supported ready-to-add feeds and marks an existing Shiki alias', async ({ page }) => {
  await page.route('**/api/v1/list', (route) => route.fulfill({ json: [
    { id: 1, title: 'My matches', type: 'liveball', url: 'https://liveball.sx' },
    { id: 2, title: 'My anime', type: 'shiki:ongoing', url: 'https://shikimori.io/#ongoing' },
  ] }));
  await page.goto('/create');

  const shortcuts = page.getByRole('group', { name: 'Ready-to-add feeds' });
  await expect(shortcuts.getByRole('button')).toHaveCount(2);
  await expect(shortcuts.getByRole('button', { name: 'Shiki ongoing, already added', exact: true })).toBeDisabled();
  await expect(shortcuts.getByRole('button', { name: 'Inbox', exact: true })).toBeEnabled();
  await expect(page.getByLabel('URL', { exact: true })).toHaveCount(0);
});

test('accepts a preset added after the page opened without reloading subscriptions', async ({ page }) => {
  let listRequests = 0;
  let submissions = 0;
  await page.route('**/api/v1/list', (route) => {
    listRequests += 1;
    return route.fulfill({ json: [] });
  });
  await page.route('**/api/v2/feeds', (route) => {
    expect(route.request().method()).toBe('POST');
    expect(route.request().postDataJSON()).toEqual(preset);
    submissions += 1;
    const result = { created: false, item: { ...preset, title: 'Original title', id: 2, userid: 1 } };
    return route.fulfill({ json: { results: [result] } });
  });
  await page.goto('/create');

  const shortcuts = page.getByRole('group', { name: 'Ready-to-add feeds' });
  await shortcuts.getByRole('button', { name: preset.title, exact: true }).click();
  const initialListRequests = listRequests;
  await addFeed(page);
  await expect(shortcuts.getByRole('button', { name: `${preset.title}, already added`, exact: true })).toBeDisabled();
  expect(submissions).toBe(1);
  expect(listRequests).toBe(initialListRequests);
});

test('restores automatic type selection after replacing the preset link', async ({ page }) => {
  await page.goto('/create');
  const shortcuts = page.getByRole('group', { name: 'Ready-to-add feeds' });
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
  const url = page.getByLabel('Link', { exact: true });
  await expect(readyToAdd).toBeChecked();
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(0);

  await shortcuts.getByRole('button', { name: 'Shiki ongoing' }).click();
  await readyToAdd.press('ArrowRight');
  await expect(byUrl).toBeChecked();
  await expect(shortcuts).toHaveCount(0);
  await expect(url).toBeEmpty();
  const manualUrl = 'https://www.youtube.com/@sendependa_dio_games';
  await url.fill(manualUrl);
  await page.getByText('Additional settings').click();
  await expect(page.getByRole('button', { name: 'Type Automatic' })).toBeVisible();

  await byUrl.press('ArrowLeft');
  await expect(page.getByLabel('URL', { exact: true })).toHaveValue(preset.url);
  await expect(shortcuts.getByRole('button', { name: 'Shiki ongoing' })).toHaveAttribute('aria-pressed', 'true');
  await readyToAdd.press('ArrowRight');
  await expect(url).toHaveValue(manualUrl);
  await page.getByText('Additional settings').click();
  await expect(page.getByLabel('Title (optional)')).toBeEmpty();
});

test('adds a Boosty author and opens a synced video post with empty text', async ({ page, context }) => {
  const url = 'http://www.boosty.to/2hidden/?ref=share';
  const feed = { id: 42, userid: 1, title: '2hidden', type: 'boosty', url };
  const item = {
    id: 90210, feed_id: feed.id, title: 'Public video on Boosty', date: '2026-12-01T12:00:00Z', text: '',
    link: 'https://boosty.to/2hidden/posts/447585f3-52b5-48ac-9f19-e3ed386375a3',
  };
  const saved: unknown[] = [];
  const requests = await openCreator(page, async (route) => {
    saved.push(route.request().postDataJSON());
    await route.fulfill({ json: { results: [{ created: true, item: feed }] } });
  });
  await page.route('**/api/v1/list', (route) => route.fulfill({ json: saved.length ? [feed] : [] }));
  await mockItemSnapshot(page, [item]);
  await mockNoItemChanges(page);
  await page.route('**/bff/open-graph?**', (route) => route.fulfill({ status: 502 }));
  await context.route(item.link, (route) => route.fulfill({ body: 'Boosty post' }));

  await page.getByLabel('Link', { exact: true }).fill(url);
  await page.getByText('Additional settings').click();
  await expect(page.getByRole('button', { name: 'Type Automatic' })).toBeVisible();
  await addFeed(page);
  expect(saved).toEqual([{ title: feed.title, type: feed.type, url }]);
  expect(requests).toEqual(['POST /api/v2/feeds']);

  await page.getByRole('link', { name: 'List', exact: true }).click();
  const source = page.getByRole('link', { name: `Open feed ${feed.title}` });
  await expect(source.getByRole('img', { name: 'Boosty feed type' })).toBeVisible();
  await expect(source.getByText('boosty.to/2hidden/?ref=share')).toBeVisible();
  await source.click();
  await expect(page.getByRole('heading', { name: feed.title })).toBeVisible();
  await expect(page.getByText(url, { exact: true })).toBeVisible();

  await page.getByRole('link', { name: 'Reader', exact: true }).click();
  const post = page.getByRole('heading', { name: item.title }).getByRole('link');
  await expect(post).toBeVisible();
  await expect(post).toHaveAttribute('href', item.link);
  const [popup] = await Promise.all([page.waitForEvent('popup'), post.click()]);
  await expect(popup).toHaveURL(item.link);
});

test('validates and saves a RuTube channel, then displays its video in the Reader', async ({ page }) => {
  const url = 'https://rutube.ru/u/example/videos/?ref=share';
  const link = 'https://rutube.ru/video/0123456789abcdef0123456789abcdef/';
  const feed = { id: 4, userid: 1, title: 'RuTube example', type: 'rutube', url };
  const requests = await openCreator(page, async (route) => {
    expect(route.request().postDataJSON()).toEqual({ url, type: 'rutube' });
    await route.fulfill({ json: { results: [{ created: true, item: feed }] } });
  });

  await page.getByText('Additional settings').click();
  await page.getByRole('button', { name: 'Type Automatic' }).click();
  await page.getByText('RuTube', { exact: true }).click();
  const urlField = page.getByLabel('Link', { exact: true });
  await urlField.fill(link);
  await page.getByRole('button', { name: 'Add feed' }).click();
  await expect(page.getByRole('alert')).toHaveText('Enter the URL of a public RuTube channel.');
  expect(requests).toEqual([]);

  await urlField.fill(url);
  await addFeed(page);
  expect(requests).toEqual(['POST /api/v2/feeds']);

  await page.route('**/api/v1/list', (route) => route.fulfill({ json: [feed] }));
  await page.goto('/');
  const sourceCard = page.getByRole('link', { name: `Open feed ${feed.title}` });
  await expect(sourceCard.getByRole('img', { name: 'RuTube feed type' })).toBeVisible();

  await mockItemSnapshot(page, [{
    id: 20, feed_id: feed.id, link, title: 'Example video',
    text: 'Example video<br><br>Video description<br>Second line',
  }]);
  await mockNoItemChanges(page);
  const image = 'https://example.com/rutube-cover.svg';
  await mockOpenGraphPreview(page, { url: link, image });
  await mockSolidImage(page, image, 640, 360, 'blue');
  await page.goto('/reader?view=review');
  const videoCard = page.locator('.reader-card');
  await expect(videoCard.getByRole('heading', { name: 'Example video' })).toBeVisible();
  await expect(videoCard.getByText('Video description Second line', { exact: true })).toBeVisible();
  await expect(videoCard.getByRole('link', { name: 'Open Example video' })).toHaveAttribute('href', link);
});
