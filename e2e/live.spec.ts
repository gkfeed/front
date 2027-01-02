import { expect, test } from '@playwright/test';
import { mockSession } from './mockSession';
import { mockItemSnapshot, mockNoItemChanges, mockOpenGraphPreview, mockSolidImage } from './mockReader';

test.beforeEach(async ({ page }) => {
  await mockNoItemChanges(page);
});

test('shows Twitch and HLTV events from the signed-in feed history', async ({ page }) => {
  await page.route('**/api/v1/list', (route) => route.fulfill({ json: [
    { id: 4, title: 'Twitch', type: 'twitch', url: 'https://www.twitch.tv/some_channel' },
    { id: 5, title: 'HLTV', type: 'hltv', url: 'https://www.hltv.org/' },
  ] }));
  await mockItemSnapshot(page, [
    {
      id: 20,
      feed_id: 4,
      link: 'https://www.twitch.tv/some_channel',
      title: 'some_channel: Tournament final',
      text: '',
    },
    {
      id: 10,
      feed_id: 5,
      link: 'https://www.hltv.org/matches/2397001/alpha-vs-bravo',
      title: 'Alpha vs Bravo',
      text: '',
    },
  ]);
  await page.route('**/bff/hltv-live?**', (route) => route.fulfill({
    json: { eventIds: ['2397001'] },
  }));
  await mockOpenGraphPreview(page, {
    url: 'https://www.hltv.org/matches/2397001/alpha-vs-bravo',
    title: 'Alpha vs Bravo',
    siteName: 'HLTV',
    providerData: {
      provider: 'hltv',
      snapshot: {
        startsAt: null,
        tournament: 'Test cup',
        teams: [{ name: 'Alpha', logo: null }, { name: 'Bravo', logo: null }],
        status: 'live',
        score: ['1', '0'],
        currentMap: { name: 'Mirage', score: ['8', '6'] },
        completedMaps: [],
        roundHistory: [],
        playerStats: null,
        teamSides: ['ct', 't'],
      },
    },
  });
  await page.route('https://static-cdn.jtvnw.net/previews-ttv/**', (route) => route.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="440" height="248"><rect width="440" height="248" fill="#9147ff"/></svg>',
  }));
  await page.route('https://player.twitch.tv/**', (route) => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><title>Twitch player</title>',
  }));
  await page.route('https://www.twitch.tv/embed/**/chat?**', (route) => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><title>Twitch chat</title>',
  }));
  await mockSession(page);
  await page.clock.install();

  await page.goto('/live');

  await expect(page.getByRole('heading', { name: 'Streams' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Esports' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Tournament final' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Alpha versus Bravo/ })).toBeVisible();
  await expect(page.getByText(/^Updated at /)).toBeVisible();

  const thumbnail = page.getByRole('img', { name: 'some_channel: Tournament final' });
  await expect(thumbnail).toBeInViewport();
  await expect.poll(() => thumbnail.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  const initialThumbnailUrl = await thumbnail.evaluate((image: HTMLImageElement) => image.src);
  expect(initialThumbnailUrl).toContain('?gkfeed-preview=');
  await page.clock.fastForward(60_000);
  await expect(thumbnail).toHaveAttribute('src', initialThumbnailUrl);
  const refreshedThumbnail = page.waitForRequest((request) => (
    request.resourceType() === 'image'
    && request.url().includes('live_user_some_channel-1920x1080.jpg?gkfeed-preview=')
    && request.url() !== initialThumbnailUrl
  ));
  await page.clock.fastForward(4 * 60_000);
  await expect(thumbnail).toHaveAttribute('src', (await refreshedThumbnail).url());

  await page.getByRole('button', { name: 'Play some_channel on Twitch' }).click();
  await expect(page.getByRole('dialog', { name: 'some_channel Twitch player' })).toBeVisible();
  await expect(page.getByTitle('some_channel Twitch chat')).toHaveCount(0);
  await page.getByRole('button', { name: 'Show Twitch chat' }).click();
  await expect(page.getByTitle('some_channel Twitch chat')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hide Twitch chat' })).toHaveAttribute('aria-pressed', 'true');
});

test('plays a live Kick stream and hides an offline channel', async ({ page }) => {
  await page.route('**/api/v1/list', (route) => route.fulfill({ json: [
    { id: 4, title: 'Kick', type: 'kick', url: 'https://kick.com/some_channel' },
  ] }));
  await mockItemSnapshot(page, ['some_channel', 'offline_channel'].map((channel, index) => ({
    id: 20 - index,
    feed_id: 4,
    link: `https://kick.com/${channel}`,
    title: `${channel}: Old title`,
    text: '<img src="https://web.kick.com/api/v1/channels/1/thumbnail.jpeg?height=720"><br>Old title',
  })));
  await page.route('https://kick.com/api/v2/channels/*/livestream', (route) => route.fulfill({
    json: { data: route.request().url().includes('/some_channel/') ? { session_title: 'Tournament final' } : null },
  }));
  await mockSolidImage(page, 'https://web.kick.com/api/v1/channels/**', 1280, 720, '#53fc18');
  await page.route('https://player.kick.com/**', (route) => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><title>Kick player</title>',
  }));
  await mockSession(page);

  await page.goto('/live');

  await expect(page.getByRole('heading', { name: 'Tournament final' })).toBeVisible();
  await expect(page.getByRole('button', { name: /on Kick$/ })).toHaveCount(1);
  await page.getByRole('button', { name: 'Play some_channel on Kick' }).click();
  await expect(page.getByRole('dialog', { name: 'some_channel Kick player' })).toBeVisible();
});
