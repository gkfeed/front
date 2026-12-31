import { expect, test } from '@playwright/test';
import { mockSession } from './mockSession';
import { measureBox, mockItemSnapshot, mockItemWithPreview, mockNoItemChanges, mockOpenGraphPreview, mockSolidImage, mockTikTokLayout } from './mockReader';

test.beforeEach(async ({ page }) => {
  await mockNoItemChanges(page);
});

test('keeps the current card after a background server deletion until the user advances', async ({ page }) => {
  let syncRequests = 0;
  let changeRequests = 0;
  const deletedIds: number[] = [];
  const item = (id: number) => ({
    id, feed_id: 4, link: `https://example.com/${id}`, title: `Item ${id}`, text: '',
  });
  await page.route('**/api/v1/list', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/v2/items/sync?**', (route) => {
    syncRequests += 1;
    return route.fulfill({
      json: { items: [item(20), item(10)], next_cursor: '', has_more: false, sync_cursor: 'initial' },
    });
  });
  await page.route('**/api/v2/items/changes?**', (route) => {
    changeRequests += 1;
    return route.fulfill({ json: changeRequests === 1
      ? { upserted: [], deleted_ids: [], next_cursor: 'first', has_more: false }
      : changeRequests === 2
        ? { upserted: [item(30)], deleted_ids: [], next_cursor: 'second', has_more: false }
        : { upserted: [item(5)], deleted_ids: [20], next_cursor: 'third', has_more: false },
    });
  });
  await page.route('**/api/v1/items/*', (route) => {
    deletedIds.push(Number(new URL(route.request().url()).pathname.split('/').at(-1)));
    return route.fulfill({ status: 200, json: {} });
  });
  await mockSession(page);

  await page.goto('/reader');
  await expect(page.getByRole('heading', { name: 'Item 20' })).toBeVisible();
  await expect.poll(() => changeRequests).toBe(1);
  await page.reload();
  await expect.poll(() => changeRequests).toBe(2);
  await expect(page.getByText('3 remaining', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Item 20' })).toBeVisible();
  expect(syncRequests).toBe(1);

  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect.poll(() => changeRequests).toBe(3);
  // Item 5 changes the count once Reader has applied the deletion and pinned item 20.
  await expect(page.getByText('4 remaining', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Item 20' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Item 30' })).toHaveCount(0);
  await page.keyboard.press('d');
  await expect(page.getByRole('heading', { name: 'Item 30' })).toBeVisible();
  await expect.poll(() => deletedIds).toEqual([20]);
});

test('keeps the revisited card when background changes add new pending items', async ({ page }) => {
  let addItem = false;
  const deletedIds: number[] = [];
  const item = (id: number) => ({
    id, feed_id: id, link: `https://example.com/${id}`, title: `Item ${id}`, text: '',
  });
  await page.route('**/api/v1/list', (route) => route.fulfill({ json: [] }));
  await mockItemSnapshot(page, [item(20), item(10)], 'initial');
  await page.route('**/api/v2/items/changes?**', (route) => route.fulfill({ json: {
    upserted: addItem ? [item(30)] : [], deleted_ids: [], next_cursor: 'latest', has_more: false,
  } }));
  await page.route('**/api/v1/items/*', (route) => {
    deletedIds.push(Number(new URL(route.request().url()).pathname.split('/').at(-1)));
    return route.fulfill({ status: 200, json: {} });
  });
  // Cards wait for metadata, so do not depend on the real example.com.
  await page.route('**/bff/open-graph?**', (route) => route.fulfill({ status: 404, json: {} }));
  await mockSession(page);

  await page.goto('/reader');
  await expect(page.getByRole('heading', { name: 'Item 20' })).toBeVisible();
  await page.keyboard.press('a');
  await expect(page.getByRole('heading', { name: 'Item 10' })).toBeVisible();
  await page.keyboard.press('a');
  await expect(page.getByRole('heading', { name: 'Item 20' })).toBeVisible();

  addItem = true;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  // The count is 2 both before and after the refresh, so wait for the new item to reach the queue.
  await expect.poll(() => page.evaluate(() => (
    JSON.parse(localStorage.getItem('gkfeed.reader-review.v1.automation') ?? '{}').pendingIds
  ))).toEqual([30]);
  await expect(page.getByText('2 remaining', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Item 20' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Item 30' })).toHaveCount(0);
  await page.keyboard.press('d');
  await expect(page.getByRole('heading', { name: 'Item 30' })).toBeVisible();
  await expect.poll(() => deletedIds).toEqual([20]);
  await page.keyboard.press('a');
  await expect(page.getByRole('heading', { name: 'Item 10' })).toBeVisible();
});

test.describe('Reader item order', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/v1/list', (route) => route.fulfill({ json: [] }));
    await mockItemSnapshot(page, [
      { id: 20, feed_id: 4, link: 'https://example.com/new', title: 'New item', text: '' },
      { id: 10, feed_id: 4, link: 'https://example.com/old', title: 'Old item', text: '' },
    ]);
    await mockSession(page);
  });

  test('switches between newest-first and oldest-first', async ({ page }) => {
    await page.goto('/reader');
    await expect(page.getByRole('heading', { name: 'New item' })).toBeVisible();

    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await page.getByRole('link', { name: 'Settings' }).click();
    await page.getByRole('radio', { name: 'Oldest first' }).click();
    await page.getByRole('link', { name: 'Reader' }).click();

    await expect(page).toHaveURL(/\/reader$/);
    await expect(page.getByRole('heading', { name: 'Old item' })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Old item' })).toBeVisible();

    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await page.getByRole('link', { name: 'Settings' }).click();
    await page.getByRole('radio', { name: 'Newest first' }).click();
    await page.getByRole('link', { name: 'Reader' }).click();

    await expect(page).toHaveURL(/\/reader$/);
    await expect(page.getByRole('heading', { name: 'New item' })).toBeVisible();
  });
});

test.describe('Reader deletion recovery', () => {
  test('retries once and restores the card from the keyboard-accessible final error', async ({ page }) => {
    let deletionAttempts = 0;
    await page.route('**/api/v1/list', (route) => route.fulfill({ json: [] }));
    await mockItemSnapshot(page, [
      { id: 20, feed_id: 4, link: 'https://example.com/first', title: 'First item', text: '' },
      { id: 10, feed_id: 5, link: 'https://example.com/second', title: 'Second item', text: '' },
    ]);
    await page.route('**/api/v1/items/20', (route) => {
      deletionAttempts += 1;
      return route.fulfill({ status: 503, json: { error: 'offline' } });
    });
    await mockSession(page);

    await page.goto('/reader');
    await page.getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByRole('heading', { name: 'Second item' })).toBeVisible();

    const finalError = page.getByRole('button', { name: /Could not delete “First item”/ });
    await expect(finalError).toBeVisible();
    expect(deletionAttempts).toBe(2);
    await finalError.focus();
    await page.keyboard.press('Enter');

    await expect(page.getByRole('heading', { name: 'First item' })).toBeVisible();
    await expect(finalError).toHaveCount(0);
    await page.getByRole('button', { name: 'Keep' }).click();
    await expect(page.getByRole('heading', { name: 'Second item' })).toBeVisible();
  });
});

test.describe('Reader fullscreen with theater mode', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/v1/list', (route) => route.fulfill({ json: [] }));
    await mockItemSnapshot(page, [{
      id: 19,
      feed_id: 4,
      link: 'https://www.youtube.com/watch?v=abc123xyz',
      title: 'Theater video',
      text: '',
    }]);
    await page.route('https://www.youtube.com/iframe_api', (route) => route.fulfill({
      contentType: 'application/javascript',
      body: 'window.YT = { Player: class { getCurrentTime() { return 0 } getDuration() { return 0 } destroy() {} } }; window.onYouTubeIframeAPIReady();',
    }));
    await page.route('https://www.youtube-nocookie.com/embed/**', (route) => route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><title>YouTube player</title>',
    }));
    await mockSolidImage(page, 'https://i.ytimg.com/vi/**', 1280, 720, '#cba6f7');
    await mockSession(page);
  });

  for (const [width, height, panelWidth] of [[2560, 1440, 360], [1366, 768, 280]]) {
    test(`fits theater video and comments at ${width}×${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.route('**/bff/youtube-timecodes**', route => route.fulfill({ json: { timecodes: [] } }));
      await page.route('**/bff/youtube-comments**', route => route.fulfill({ json: { comments: [] } }));
      await page.goto('/reader');
      await page.getByRole('button', { name: 'Play video Theater video' }).click();

      const video = page.locator('.reader-card__preview--player');
      const videoWidth = async () => Math.round((await measureBox(video)).width);
      const target = Math.round(width * 0.82);
      await expect.poll(videoWidth).toBe(target);
      await page.getByRole('button', { name: 'Show YouTube comments' }).click();
      await expect(page.locator('.youtube-comments')).toHaveCSS('width', `${panelWidth}px`);
      // Reserve the outer padding and border on both sides.
      await expect.poll(videoWidth).toBe(Math.min(target, width - 2 * 33 - panelWidth));
      await expectYoutubePlayerToBeSixteenByNine(page);
      const stage = await measureBox(page.locator('.reader-card__player-stage'));
      expect(stage.x * 2 + stage.width).toBeCloseTo(width, 0);
      expect(stage.y + stage.height).toBeLessThanOrEqual(height);

      await page.getByRole('button', { name: 'Hide YouTube comments' }).click();
      await expect.poll(videoWidth).toBe(target);
    });
  }

  for (const theme of ['mocha', 'latte']) {
    test(`keeps the theater toolbar neutral and readable in ${theme}`, async ({ page }) => {
      await page.addInitScript((value) => localStorage.setItem('gkfeed.theme', value), theme);
      await page.route('**/bff/youtube-timecodes**', route => route.fulfill({
        json: { timecodes: [{ title: 'Introduction', seconds: 0, thumbnailUrl: null }] },
      }));
      await page.route('**/bff/youtube-comments**', route => route.fulfill({ json: { comments: [] } }));
      await page.goto('/reader');
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await page.getByRole('button', { name: 'Play video Theater video' }).click();

      for (const panel of ['YouTube comments', 'video timecodes']) {
        await page.getByRole('button', { name: `Show ${panel}` }).click();
        const pressed = page.getByRole('button', { name: `Hide ${panel}` });
        await expect(pressed).toHaveCSS('color', 'rgb(247, 247, 248)');
        await expect(pressed).toHaveCSS('background-color', 'rgb(61, 61, 67)');
      }
      const exit = page.getByRole('button', { name: 'Exit theater mode' });
      await expect(exit).toHaveCSS('background-color', 'rgb(36, 36, 40)');
      await expect(page.locator('.youtube-timecodes time')).toHaveCSS('color', 'rgb(247, 247, 248)');
      await expect(page.locator('.youtube-timecodes time')).toHaveCSS('background-color', 'rgb(24, 24, 27)');
    });
  }

  for (const [locale, width, label, name] of [
    ['ru-RU', 390, 'Выйти', 'Выйти из театрального режима'],
    ['ru-RU', 320, 'Выйти', 'Выйти из театрального режима'],
    ['ru-RU', 1366, 'Выйти из театрального режима', 'Выйти из театрального режима'],
    ['en-US', 390, 'Exit', 'Exit theater mode'],
  ] as const) {
    test.describe(`${locale} theater toolbar at ${width}px`, () => {
      test.use({ locale, viewport: { width, height: 720 } });

      test('keeps each button on one line inside the toolbar', async ({ page }) => {
        await page.route('**/bff/youtube-timecodes**', route => route.fulfill({
          json: { timecodes: [{ title: 'Introduction', seconds: 0, thumbnailUrl: null }] },
        }));
        await page.goto('/reader');
        await page.locator('.reader-card__preview-trigger').click();
        await expect(page.locator('.reader-card__timecodes-toggle')).toBeVisible();

        const exit = page.getByRole('button', { name, exact: true });
        await expect(exit.getByText(label, { exact: true })).toBeVisible();
        const toolbar = await measureBox(page.locator('.reader-card__player-toolbar'));
        for (const button of await page.locator('.reader-card__player-toolbar button').all()) {
          const box = await measureBox(button);
          expect(box.height).toBe(36);
          expect(box.x).toBeGreaterThanOrEqual(toolbar.x);
          expect(box.x + box.width).toBeLessThanOrEqual(toolbar.x + toolbar.width);
        }
      });
    });
  }

  test.describe('Russian YouTube card at 320px', () => {
    test.use({ locale: 'ru-RU', viewport: { width: 320, height: 760 } });

    for (const withTimecodes of [true, false]) {
      test(`fits one row after exiting theater ${withTimecodes ? 'with' : 'without'} timecodes`, async ({ page }) => {
        const timecodes = withTimecodes ? [{ title: 'Начало', seconds: 0, thumbnailUrl: null }] : [];
        await page.route('**/bff/youtube-timecodes**', route => route.fulfill({ json: { timecodes } }));
        await page.goto('/reader');
        const loaded = page.waitForResponse('**/bff/youtube-timecodes**');
        await page.locator('.reader-card__preview-trigger').click();
        await loaded;
        await page.getByRole('button', { name: 'Выйти из театрального режима' }).click();

        const toolbar = page.locator('.reader-card__player-toolbar');
        const buttons = toolbar.getByRole('button');
        const enter = toolbar.getByRole('button', { name: 'Войти в театральный режим' });
        await expect(enter).toBeVisible();
        await expect(buttons).toHaveText(withTimecodes
          ? ['Таймкоды', '2x', 'Комментарии', '↗']
          : ['2x', 'Комментарии', '↗'], { useInnerText: true });
        const bounds = await measureBox(toolbar);
        const row = await measureBox(enter);
        for (const button of await buttons.all()) {
          const box = await measureBox(button);
          expect(box.y).toBe(row.y);
          expect(box.height).toBe(40);
          expect(box.x).toBeGreaterThanOrEqual(bounds.x);
          expect(box.x + box.width).toBeLessThanOrEqual(bounds.x + bounds.width);
          expect(await button.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
        }
      });
    }
  });

  test('hides the Reader fullscreen control while theater mode is open', async ({ page }) => {
    await page.goto('/reader');
    const playVideo = page.getByRole('button', { name: 'Play video Theater video' });
    await expect(playVideo).toBeVisible();

    await page.getByRole('button', { name: 'Open Reader fullscreen' }).click();
    const exitFullscreen = page.locator('.reader__fullscreen-toolbar').getByRole('button', { name: 'Exit Reader fullscreen' });
    await expect(exitFullscreen).toBeVisible();

    await playVideo.click();
    await expect(page.getByRole('button', { name: 'Exit theater mode' })).toBeVisible();
    await expect(exitFullscreen).toBeHidden();
    await expectYoutubePlayerToBeSixteenByNine(page);

    const speedToggle = page.getByRole('button', { name: 'Playback speed: 2x' });
    const commentsToggle = page.getByRole('button', { name: 'Show YouTube comments' });
    const [speedBox, commentsBox] = await Promise.all([
      speedToggle.boundingBox(),
      commentsToggle.boundingBox(),
    ]);
    expect(speedBox).not.toBeNull();
    expect(commentsBox).not.toBeNull();
    expect(await speedToggle.evaluate((element) => getComputedStyle(element).position)).toBe('static');
    expect(commentsBox!.x - (speedBox!.x + speedBox!.width)).toBeGreaterThanOrEqual(0);
    expect(commentsBox!.x - (speedBox!.x + speedBox!.width)).toBeLessThanOrEqual(8);

    await page.getByRole('button', { name: 'Exit theater mode' }).click();
    await expect(exitFullscreen).toBeVisible();
    await expectYoutubePlayerToBeSixteenByNine(page);
  });

  test('keeps YouTube thumbnail corners square inside the fullscreen card', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/reader');
    const preview = page.locator('.reader-card--youtube .reader-card__preview');
    const image = preview.locator('img');
    await expect(image).toBeVisible();

    await page.getByRole('button', { name: 'Open Reader fullscreen' }).click();
    await expect(page.locator('main')).toHaveAttribute('data-reader-fullscreen', 'true');
    await expect(preview).toHaveCSS('border-radius', '0px');
    await expect(preview).toHaveCSS('clip-path', 'none');
    await expect(image).toHaveCSS('border-radius', '0px');
    await expect(image).toHaveCSS('clip-path', 'none');
  });

  test('fills the fullscreen card with a low-resolution YouTube fallback', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.route('https://i.ytimg.com/vi/**/maxresdefault.jpg', (route) => route.fulfill({
      status: 404,
    }));
    await mockSolidImage(page, 'https://i.ytimg.com/vi/**/mqdefault.jpg', 320, 180, '#cba6f7');
    await page.goto('/reader');
    const preview = page.locator('.reader-card--youtube .reader-card__preview');
    const image = preview.locator('img');
    await expect(image).toBeVisible();
    await expect(image).toHaveAttribute('src', /\/mqdefault\.jpg$/);

    await page.evaluate(() => {
      document.documentElement.dataset.readerFullscreen = 'true';
      document.querySelector<HTMLElement>('main')!.dataset.readerFullscreen = 'true';
      document.dispatchEvent(new Event('readerfullscreenchange'));
    });

    const previewBox = await measureBox(preview);
    const imageBox = await measureBox(image);
    const cardBox = await measureBox(page.locator('.reader-card--youtube'));
    const actionsBox = await measureBox(page.locator('.reader__actions'));
    expect(Math.abs(previewBox.width / previewBox.height - 16 / 9)).toBeLessThan(0.01);
    expect(Math.abs(previewBox.width - imageBox.width)).toBeLessThan(2);
    expect(Math.abs(previewBox.height - imageBox.height)).toBeLessThan(2);
    expect(previewBox.width).toBeGreaterThan(cardBox.width * 0.7);
    expect(previewBox.y + previewBox.height).toBeLessThanOrEqual(actionsBox.y);
  });
});

async function expectYoutubePlayerToBeSixteenByNine(page: import('@playwright/test').Page) {
  const preview = page.locator('.reader-card--youtube .reader-card__preview--player');
  const iframe = preview.locator('iframe');
  await expect(iframe).toBeVisible();
  const previewBox = await measureBox(preview);
  const iframeBox = await measureBox(iframe);
  expect(Math.abs(previewBox.width / previewBox.height - 16 / 9)).toBeLessThan(0.01);
  expect(Math.abs(previewBox.width - iframeBox.width)).toBeLessThan(2);
  expect(Math.abs(previewBox.height - iframeBox.height)).toBeLessThan(2);
}

test.describe('Fullscreen player card flow', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/v1/list', (route) => route.fulfill({ json: [] }));
    await mockItemWithPreview(page, {
      id: 21,
      feed_id: 4,
      link: 'https://matreshka.tv/video/LHAN5jgduhC',
      title: 'Video title | Channel name',
    }, {
      title: 'Video title',
      image: 'https://example.com/player-poster.jpg',
      siteName: 'Matreshka',
      type: 'video',
    });
    await mockSolidImage(page, 'https://example.com/player-poster.jpg', 1600, 900, '#89b4fa');
    await mockSession(page);
  });

  test('keeps a video preview next to its description', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto('/reader');
    await expect(page.locator('.reader-card--matreshka img')).toBeVisible();
    await page.getByRole('button', { name: 'Open Reader fullscreen' }).click();

    const gap = await page.evaluate(() => {
      const preview = document.querySelector('.reader-card--matreshka .reader-card__preview-trigger-wrap')
        ?.getBoundingClientRect();
      const copy = document.querySelector('.reader-card--matreshka .reader-card__copy')
        ?.getBoundingClientRect();
      return preview && copy ? copy.top - preview.bottom : null;
    });

    expect(gap).not.toBeNull();
    expect(gap!).toBeGreaterThanOrEqual(0);
    expect(gap!).toBeLessThanOrEqual(24);
  });
});

test.describe('Fullscreen text card flow', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/v1/list', (route) => route.fulfill({ json: [] }));
    await mockItemWithPreview(page, {
      id: 15,
      feed_id: 15,
      link: 'https://calnewport.com/war-with-ai-agents/',
      title: 'Are We at War with AI Agent “Civilizations”?',
    }, {
      siteName: 'calnewport.com',
      type: 'article',
    });
    await mockSession(page);
  });

  test('keeps a card without media compact in fullscreen', async ({ page }) => {
    await page.setViewportSize({ width: 2048, height: 1152 });
    await page.goto('/reader');
    await expect(page.getByRole('heading', {
      name: 'Are We at War with AI Agent “Civilizations”?',
    })).toBeVisible();
    await expect(page.locator('.reader-card__preview')).toHaveCount(0);

    await page.getByRole('button', { name: 'Open Reader fullscreen' }).click();
    await expect(page.locator('.reader__fullscreen-toolbar').getByRole('button', {
      name: 'Exit Reader fullscreen',
    })).toBeVisible();

    const bounds = await page.evaluate(() => {
      const item = document.querySelector<HTMLElement>('.reader__item')!.getBoundingClientRect();
      const card = document.querySelector<HTMLElement>('.reader-card')!.getBoundingClientRect();
      const actions = document.querySelector<HTMLElement>('.reader__actions')!.getBoundingClientRect();
      const reader = document.querySelector<HTMLElement>('.reader')!.getBoundingClientRect();
      const footer = document.querySelector<HTMLElement>('.reader__footer')!.getBoundingClientRect();
      return {
        itemHeight: item.height,
        itemCenter: item.top + item.height / 2,
        cardHeight: card.height,
        cardActionsGap: actions.top - card.bottom,
        readerCenter: reader.top + reader.height / 2,
        footerBottom: footer.bottom,
        viewportHeight: window.innerHeight,
      };
    });

    expect(bounds.cardHeight).toBeLessThanOrEqual(360);
    expect(bounds.itemHeight).toBeLessThan(bounds.viewportHeight * 0.6);
    expect(Math.abs(bounds.itemCenter - bounds.readerCenter)).toBeLessThanOrEqual(10);
    expect(bounds.cardActionsGap).toBeGreaterThanOrEqual(0);
    expect(bounds.footerBottom).toBe(bounds.viewportHeight - 28);
  });
});

test('keeps the Spotify album title close to the fullscreen player without moving review actions', async ({ page }) => {
  const link = 'https://open.spotify.com/album/5n9oHQlYB2XRQZqFrJILxx';
  const title = 'Album preview';
  await page.setViewportSize({ width: 1920, height: 1080 });
  await mockSession(page);
  await page.route('**/api/v1/list', (route) => route.fulfill({ json: [] }));
  await mockItemSnapshot(page, [{ id: 1, feed_id: 1, link, title, text: '' }]);
  await page.route('**/bff/open-graph?**', (route) => route.fulfill({ json: {
    url: link,
    title,
    description: null,
    image: 'https://example.com/album-cover.svg',
    video: null,
    siteName: 'Spotify',
    type: 'music.album',
    spotifyTrackIds: ['4Wg5L3M5gdP9E3yJr9tZZG', '11dFghVXANMlKmJXsNCbNl'],
    providerData: null,
  } }));
  await page.route('https://example.com/album-cover.svg', (route) => route.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="gold"/></svg>',
  }));
  await page.route('https://open.spotify.com/embed/album/**', (route) => route.fulfill({
    contentType: 'text/html', body: '<p>Spotify album embed</p>',
  }));
  await page.route('https://open.spotify.com/embed/iframe-api/v1', (route) => route.abort());

  await page.goto('/reader');
  const cover = page.getByRole('button', { name: `Play ${title} on Spotify` });
  await expect(cover).toBeVisible();
  await page.getByRole('button', { name: 'Open Reader fullscreen' }).click();
  await expect(page.locator('#reader-review-panel')).toHaveClass(/reader__item--fullscreen/);

  const actions = page.locator('.reader__actions');
  const originalActions = await actions.boundingBox();
  await cover.click();
  const player = page.getByTitle(`Spotify player: ${title}`);
  await expect(player).toBeVisible();
  await expect(page.locator('.reader-card--spotify')).toHaveCSS('overflow-y', 'visible');
  const preview = page.locator('.reader-card__preview--spotify-player');
  const previewBox = (await preview.boundingBox())!;
  const titleBox = (await page.getByRole('heading', { name: title }).boundingBox())!;

  expect(previewBox.width).toBeGreaterThanOrEqual(900);
  expect(previewBox.height).toBeGreaterThan(352);
  const toolbarBox = (await page.locator('.reader-card__spotify-actions').boundingBox())!;
  expect(toolbarBox.y).toBeGreaterThanOrEqual(previewBox.y + previewBox.height);
  const titleGap = titleBox.y - (toolbarBox.y + toolbarBox.height);
  expect(titleGap).toBeGreaterThanOrEqual(0);
  expect(titleGap).toBeLessThanOrEqual(24);
  expect(await actions.boundingBox()).toEqual(originalActions);
});

test.describe('TikTok player on iPad-sized readers', () => {
  test.beforeEach(async ({ page }) => {
    await mockTikTokLayout(page);
    await mockSolidImage(page, 'https://example.com/poster.jpg', 1200, 675, '#a6e3a1');
    await mockSession(page);
  });

  test('stays visible in portrait', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 1366 });
    await page.goto('/reader');

    const player = page.locator('.reader-card__preview--tiktok');
    await expect(player).toBeVisible();
    const box = await measureBox(player);

    expect(box.width).toBeGreaterThan(550);
    expect(box.width).toBeLessThan(600);
    expect(box.height).toBeGreaterThan(1_000);
    expect(box.height).toBeLessThan(1_050);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(1024);

    const commentsButtonBox = await measureBox(page.getByRole('button', { name: 'Show comments' }));
    expect(commentsButtonBox.y).toBeGreaterThanOrEqual(box.y + box.height);
    expect(commentsButtonBox.x + commentsButtonBox.width).toBeLessThanOrEqual(1024);
  });

  test('automatically opens TikTok in fullscreen on mobile with a copy-link action', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/reader');

    await expect(page.getByRole('button', { name: 'Exit Reader fullscreen' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'More review actions' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Scroll view' })).toHaveCount(0);
    const controls = page.getByRole('complementary', { name: 'Review controls' });
    const showComments = controls.getByRole('button', { name: 'Show comments' });
    await expect(showComments).toBeVisible();
    await expect(showComments).toHaveAttribute('aria-expanded', 'false');
    await expect(controls.getByRole('button', { name: 'Copy link' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Open original' })).toHaveCount(0);
  });

  test('stays out of fullscreen after leaving TikTok fullscreen', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/reader');

    const navbar = page.locator('.nav');
    const fullscreenButton = page.getByRole('button', { name: 'Exit Reader fullscreen' });
    await expect(navbar).toBeHidden();
    await expect(fullscreenButton).toBeVisible();
    await fullscreenButton.click();
    await expect(navbar).toBeVisible();
    await expect(page.locator('#main').getByRole('button', {
      name: 'Open Reader fullscreen',
    })).toBeVisible();
    await expect(page.locator('html')).not.toHaveAttribute('data-reader-fullscreen', 'true');

    // A viewport change must not undo an explicit exit for the current TikTok.
    await page.setViewportSize({ width: 700, height: 844 });
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator('#main').getByRole('button', {
      name: 'Open Reader fullscreen',
    })).toBeVisible();
    await expect(page.locator('html')).not.toHaveAttribute('data-reader-fullscreen', 'true');
  });

  test('uses the available height in landscape', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 1024 });
    await page.goto('/reader');

    const player = page.locator('.reader-card__preview--tiktok');
    await expect(player).toBeVisible();
    const box = await measureBox(player);

    expect(box.width).toBeGreaterThan(440);
    expect(box.height).toBeGreaterThan(780);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(1366);
  });

  test('does not shrink when comments are shown', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 1024 });
    await page.goto('/reader');

    const player = page.locator('.reader-card__preview--tiktok');
    await expect(player).toBeVisible();
    const collapsedBox = await measureBox(player);

    await page.getByRole('button', { name: 'Show comments' }).click();
    await expect(page.getByRole('button', { name: 'Hide comments' })).toBeVisible();
    const expandedBox = await measureBox(player);

    expect(expandedBox.width).toBeGreaterThanOrEqual(collapsedBox.width - 1);
    expect(expandedBox.height).toBeGreaterThanOrEqual(collapsedBox.height - 1);
  });

  test('uses free horizontal space for comments in a tall desktop viewport', async ({ page }) => {
    await page.setViewportSize({ width: 1224, height: 1401 });
    await page.goto('/reader');

    await page.getByRole('button', { name: 'Show comments' }).click();
    const commentsBox = await measureBox(page.locator('.tiktok-comments'));

    expect(commentsBox.width).toBeGreaterThanOrEqual(420);
    expect(commentsBox.width).toBeLessThanOrEqual(620);
  });

  test('makes the TikTok player larger in fullscreen', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 1024 });
    await page.goto('/reader');

    const player = page.locator('.reader-card__preview--tiktok');
    await expect(player).toBeVisible();
    await page.getByRole('button', { name: 'Show comments' }).click();
    const regularBox = await measureBox(player);

    await page.getByRole('button', { name: 'Open Reader fullscreen' }).click();
    await expect(page.locator('.reader__fullscreen-toolbar').getByRole('button', {
      name: 'Exit Reader fullscreen',
    })).toBeVisible();
    const fullscreenBox = await measureBox(player);

    expect(fullscreenBox.width).toBeGreaterThan(regularBox.width);
    expect(fullscreenBox.height).toBeGreaterThan(regularBox.height);
    expect(Math.abs(fullscreenBox.width * 16 / 9 - fullscreenBox.height)).toBeLessThan(1);
  });

  test('keeps the TikTok comments rail wide in fullscreen', async ({ page }) => {
    await page.setViewportSize({ width: 2560, height: 1440 });
    await page.goto('/reader');

    await page.getByRole('button', { name: 'Show comments' }).click();
    const comments = page.locator('.tiktok-comments');
    await measureBox(comments);

    await page.getByRole('button', { name: 'Open Reader fullscreen' }).click();
    await expect(page.locator('.reader__fullscreen-toolbar').getByRole('button', {
      name: 'Exit Reader fullscreen',
    })).toBeVisible();
    const fullscreenBox = await measureBox(comments);

    expect(fullscreenBox.width).toBeGreaterThanOrEqual(420);
    expect(fullscreenBox.width).toBeLessThanOrEqual(620);
  });

  test('does not add vertical bars around fullscreen feed images', async ({ page }) => {
    await mockItemSnapshot(page, [{
      id: 22,
      feed_id: 4,
      link: 'https://www.reddit.com/r/opensource/comments/abc/event_dispatch/',
      title: 'Event Dispatch',
      text: '<img src="https://example.com/reddit-card.jpg">',
    }]);
    await mockSolidImage(page, 'https://example.com/reddit-card.jpg', 1280, 720, '#11111b');
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/reader');

    await expect(page.locator('.reader-card__preview img')).toBeVisible();
    await page.getByRole('button', { name: 'Open Reader fullscreen' }).click();

    const bounds = await page.evaluate(() => {
      const preview = document.querySelector<HTMLElement>('.reader-card__preview')?.getBoundingClientRect();
      const image = document.querySelector<HTMLImageElement>('.reader-card__preview img')?.getBoundingClientRect();
      return {
        previewHeight: preview?.height ?? 0,
        imageHeight: image?.height ?? 0,
        actionsBottom: document.querySelector<HTMLElement>('.reader__actions')?.getBoundingClientRect().bottom ?? 0,
        viewportHeight: window.innerHeight,
      };
    });

    expect(Math.abs(bounds.previewHeight - bounds.imageHeight)).toBeLessThan(3);
    expect(bounds.actionsBottom).toBeLessThanOrEqual(bounds.viewportHeight);
  });

  test('fits wide Instagram photos above fullscreen controls', async ({ page }) => {
    await mockItemWithPreview(page, {
      id: 24,
      feed_id: 4,
      link: 'https://www.instagram.com/p/wide-photo/',
      title: 'inst: photographer',
    }, {
      title: 'Wide photo',
      image: 'https://example.com/instagram-wide.jpg',
      siteName: 'Instagram',
      type: 'photo',
    });
    await mockSolidImage(page, 'https://example.com/instagram-wide.jpg', 1600, 900, '#11111b');
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/reader');

    const image = page.locator('.reader-card--instagram-photo img');
    await expect(image).toBeVisible();
    await expect(page.locator('.reader-card--instagram-photo .reader-card__preview'))
      .toHaveAttribute('data-media-orientation', 'landscape');
    await measureBox(image);

    await page.getByRole('button', { name: 'Open Reader fullscreen' }).click();
    await expect.poll(async () => {
      return page.evaluate(() => {
        const currentImageBox = document.querySelector('.reader-card--instagram-photo img')?.getBoundingClientRect();
        const currentActionsBox = document.querySelector('.reader__actions')?.getBoundingClientRect();
        if (!currentImageBox || !currentActionsBox) return false;
        return currentImageBox.bottom <= currentActionsBox.top;
      });
    }).toBe(true);
    const fullscreenLayout = await page.evaluate(() => {
      const currentImageBox = document.querySelector('.reader-card--instagram-photo img')?.getBoundingClientRect();
      const currentActionsBox = document.querySelector('.reader__actions')?.getBoundingClientRect();
      return currentImageBox && currentActionsBox ? {
        actionsBottom: currentActionsBox.bottom,
        actionsTop: currentActionsBox.top,
        imageBottom: currentImageBox.bottom,
        imageHeight: currentImageBox.height,
        imageWidth: currentImageBox.width,
      } : null;
    });

    expect(fullscreenLayout).not.toBeNull();
    expect(fullscreenLayout!.imageWidth).toBeGreaterThan(900);
    expect(Math.abs(fullscreenLayout!.imageWidth / fullscreenLayout!.imageHeight - 16 / 9)).toBeLessThan(0.01);
    expect(fullscreenLayout!.imageBottom).toBeLessThanOrEqual(fullscreenLayout!.actionsTop);
    expect(fullscreenLayout!.actionsBottom).toBeLessThanOrEqual(800);
  });

  test('keeps Instagram identity on a portrait photo', async ({ page }) => {
    await mockItemWithPreview(page, {
      id: 25,
      feed_id: 4,
      link: 'https://www.instagram.com/p/portrait-photo/',
      title: 'inst: portrait_creator',
    }, {
      title: 'Portrait photo',
      image: 'https://example.com/instagram-portrait.jpg',
      siteName: 'Instagram',
      type: 'photo',
    });
    await mockSolidImage(page, 'https://example.com/instagram-portrait.jpg', 900, 1200, '#f9e2af');
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/reader');

    const preview = page.locator('.reader-card--instagram-photo .reader-card__preview');
    await expect(preview).toHaveAttribute('data-media-orientation', 'portrait');
    await page.getByRole('button', { name: 'Open Reader fullscreen' }).click();

    await expect.poll(async () => {
      return page.evaluate(() => {
        const currentImageBox = document.querySelector('.reader-card--instagram-photo img')?.getBoundingClientRect();
        const currentIdentityBox = document.querySelector('.reader-card__short-video-identity')?.getBoundingClientRect();
        if (!currentImageBox || !currentIdentityBox) return false;
        return currentIdentityBox.top >= currentImageBox.top;
      });
    }).toBe(true);
    const overlayLayout = await page.evaluate(() => {
      const currentImageBox = document.querySelector('.reader-card--instagram-photo img')?.getBoundingClientRect();
      const currentIdentityBox = document.querySelector('.reader-card__short-video-identity')?.getBoundingClientRect();
      return currentImageBox && currentIdentityBox ? {
        identityLeft: currentIdentityBox.left,
        identityRight: currentIdentityBox.right,
        identityTop: currentIdentityBox.top,
        imageHeight: currentImageBox.height,
        imageLeft: currentImageBox.left,
        imageRight: currentImageBox.right,
        imageTop: currentImageBox.top,
      } : null;
    });
    expect(overlayLayout).not.toBeNull();
    expect(overlayLayout!.identityLeft).toBeGreaterThanOrEqual(overlayLayout!.imageLeft);
    expect(overlayLayout!.identityRight).toBeLessThanOrEqual(overlayLayout!.imageRight);
    expect(overlayLayout!.identityTop).toBeGreaterThanOrEqual(overlayLayout!.imageTop);
    expect(overlayLayout!.identityTop).toBeLessThan(overlayLayout!.imageTop + overlayLayout!.imageHeight / 3);
  });

  test('keeps the full VK image visible in regular and fullscreen cards', async ({ page }) => {
    await mockItemSnapshot(page, [{
      id: 23,
      feed_id: 567,
      link: 'https://vk.com/wall-123_456',
      title: 'Рифмы и Панчи',
      text: '<img src="https://example.com/vk-card-cropped.jpg"><br>Post description',
    }]);
    await mockSolidImage(page, 'https://example.com/vk-card-cropped.jpg', 640, 360, '#11111b');
    await mockOpenGraphPreview(page, {
      url: 'https://vk.com/wall-123_456',
      title: 'Рифмы и Панчи',
      image: 'https://example.com/vk-card-original.jpg',
      siteName: 'VK',
      type: 'article',
    });
    await mockSolidImage(page, 'https://example.com/vk-card-original.jpg', 900, 1200, '#447bba');
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/reader');

    const preview = page.locator('.reader-card--vk .reader-card__preview');
    const image = preview.locator('img');
    await expect(preview).toBeVisible();
    await expect(image).toHaveAttribute('src', 'https://example.com/vk-card-original.jpg');
    await expect(image).toHaveCSS('object-fit', 'contain');
    await expect(page.locator('.reader-card--vk .reader-card__copy')).toContainText('Рифмы и Панчи');
    await expect(page.locator('.reader-card--vk .reader-card__description')).toHaveText('Post description');
    await expect(page.getByRole('link', { name: 'Open original' })).toHaveCount(0);
    const box = await measureBox(preview);

    expect(box.height).toBeGreaterThan(200);
    expect(Math.abs(box.width / box.height - 3 / 4)).toBeLessThan(0.01);

    await page.getByRole('button', { name: 'Open Reader fullscreen' }).click();
    await expect(image).toHaveCSS('object-fit', 'contain');
    await expect(preview).toHaveAttribute('data-media-orientation', 'portrait');
    await expect(page.locator('.reader__item')).toHaveClass(/reader__item--fullscreen/);
    const fullscreenPreviewBox = await measureBox(preview);
    const fullscreenImageBox = await measureBox(image);
    const fullscreenCardBox = await measureBox(page.locator('.reader-card--vk'));
    const fullscreenCopyBox = await measureBox(page.locator('.reader-card--vk .reader-card__copy'));

    expect(Math.abs(fullscreenPreviewBox.width - fullscreenImageBox.width)).toBeLessThan(2);
    expect(Math.abs(fullscreenPreviewBox.height - fullscreenImageBox.height)).toBeLessThan(2);
    expect(Math.abs(fullscreenImageBox.width / fullscreenImageBox.height - 3 / 4)).toBeLessThan(0.01);
    expect(fullscreenImageBox.width).toBeGreaterThan(0.5 * 800);
    expect(fullscreenImageBox.x - fullscreenCardBox.x).toBeLessThan(0.26 * fullscreenCardBox.width);
    expect(fullscreenCopyBox.x).toBeGreaterThan(fullscreenImageBox.x + fullscreenImageBox.width);
    const imageCenter = fullscreenImageBox.y + fullscreenImageBox.height / 2;
    const copyCenter = fullscreenCopyBox.y + fullscreenCopyBox.height / 2;
    expect(Math.abs(imageCenter - copyCenter)).toBeLessThan(2);

    await expect(page.locator('.reader__reset')).toHaveCount(0);
    const remaining = page.locator('.reader__remaining');
    await expect(remaining.locator('.reader__count')).toBeVisible();
    const remainingBox = await measureBox(remaining);
    const share = await measureBox(page.locator('.reader__count-row .reader__share'));
    const gap = share.x - remainingBox.x - remainingBox.width;
    expect(gap).toBeGreaterThanOrEqual(8);
    expect(gap).toBeLessThanOrEqual(16);
  });

  test('switches VK post photos in regular and fullscreen cards', async ({ page }) => {
    const photos = ['first', 'second', 'third'];
    await mockItemSnapshot(page, [{
      id: 42,
      feed_id: 567,
      link: 'https://vk.com/wall-187455013_1261115',
      title: 'Wild Rift',
      text: '<img src="https://example.com/first.svg">',
    }]);
    for (const name of photos) {
      await page.route(`https://example.com/${name}.svg`, (route) => route.fulfill({
        contentType: 'image/svg+xml',
        body: `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="900"><rect width="900" height="900" fill="#334455"/></svg>`,
      }));
    }
    await mockOpenGraphPreview(page, {
      url: 'https://vk.com/wall-187455013_1261115',
      title: 'Wild Rift',
      image: 'https://example.com/first.svg',
      siteName: 'VK',
      type: 'article',
      providerData: { provider: 'vk', images: photos.map((name) => `https://example.com/${name}.svg`) },
    });
    await page.goto('/reader');

    const carousel = page.locator('.reader-card__vk-carousel');
    const image = carousel.locator('.reader-card__image-surface img');
    const previous = carousel.getByRole('button', { name: 'Previous slide' });
    const next = carousel.getByRole('button', { name: 'Next slide' });
    await expect(image).toHaveAttribute('src', 'https://example.com/first.svg');
    const imageBox = await measureBox(image);
    const previousBox = await measureBox(previous);
    const nextBox = await measureBox(next);
    expect(previousBox.x).toBeLessThan(imageBox.x + imageBox.width * 0.1);
    expect(nextBox.x).toBeGreaterThan(imageBox.x + imageBox.width * 0.85);
    expect(Math.abs(previousBox.y + previousBox.height / 2 - imageBox.y - imageBox.height / 2)).toBeLessThan(2);
    await next.click();
    await expect(image).toHaveAttribute('src', 'https://example.com/second.svg');
    await page.getByRole('button', { name: 'Open Reader fullscreen' }).click();
    await expect(page.locator('main')).toHaveAttribute('data-reader-fullscreen', 'true');
    const fullscreenImageBox = (await image.boundingBox())!;
    const fullscreenPreviousBox = (await previous.boundingBox())!;
    const fullscreenNextBox = (await next.boundingBox())!;
    expect(fullscreenPreviousBox.x).toBeGreaterThan(fullscreenImageBox.x);
    expect(fullscreenNextBox.x + fullscreenNextBox.width)
      .toBeLessThan(fullscreenImageBox.x + fullscreenImageBox.width);
    await next.click();
    await expect(image).toHaveAttribute('src', 'https://example.com/third.svg');
    await expect(carousel.getByText('3 / 3')).toBeVisible();
    await page.locator('#main').getByRole('button', { name: 'Exit Reader fullscreen' }).focus();
    await page.keyboard.press('ArrowLeft');
    await expect(image).toHaveAttribute('src', 'https://example.com/second.svg');
    await previous.click();
    await expect(image).toHaveAttribute('src', 'https://example.com/first.svg');
  });

  test('puts copy before the VK service banner in fullscreen', async ({ page }) => {
    const postText = 'Хочу искренне поблагодарить Николая Островского, владельца паблика. '
      + 'Если бы он не нашёл информацию о судебном решении, я бы об этом даже не узнал, '
      + 'и мне бы, по итогу, начислили огромный штраф.';
    await mockItemWithPreview(page, {
      id: 27,
      feed_id: 567,
      link: 'https://vk.com/wall-147782201_857022',
      title: 'МЫСЛИ СТАСА',
      text: postText,
    }, {
      url: 'https://vk.ru/wall-147782201_857022',
      title: 'Мысли Стаса. Пост со стены.',
      description: postText,
      image: 'https://example.com/vk-feed-placeholder.png',
      siteName: 'ВКонтакте',
      type: 'article',
    });
    await mockSolidImage(page, 'https://example.com/vk-feed-placeholder.png', 1920, 1010, '#07f');
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto('/reader');

    const preview = page.locator('.reader-card--vk .reader-card__preview');
    await expect(preview).toHaveAttribute('data-vk-feed-placeholder', '');
    await page.getByRole('button', { name: 'Open Reader fullscreen' }).click();
    await expect(page.locator('#reader-review-panel')).toHaveClass(/reader__item--fullscreen/);

    const previewBox = await measureBox(preview);
    const copyBox = await measureBox(page.locator('.reader-card--vk .reader-card__copy'));
    expect(copyBox.y + copyBox.height).toBeLessThanOrEqual(previewBox.y);
    expect(copyBox.width).toBeLessThanOrEqual(762);
    expect(copyBox.height).toBeLessThan(500);
    expect(previewBox.width).toBeLessThanOrEqual(442);
  });

  test('clips square VK post images to rounded corners', async ({ page }) => {
    await mockItemWithPreview(page, {
      id: 26,
      feed_id: 567,
      link: 'https://vk.com/wall-182864292_1335509',
      title: 'STREAM INSIDE',
      text: 'Post description',
    }, {
      url: 'https://vk.ru/wall-182864292_1335509',
      title: 'STREAM INSIDE. Пост со стены.',
      description: 'Post description',
      image: 'https://example.com/vk-square.jpg',
      siteName: 'ВКонтакте',
      type: 'article',
    });
    await mockSolidImage(page, 'https://example.com/vk-square.jpg', 1200, 1200, '#f9e2af');
    await page.setViewportSize({ width: 2048, height: 1152 });
    await page.goto('/reader');
    await expect(page.locator('.reader-card__preview--image img')).toBeVisible();
    await page.getByRole('button', { name: 'Open Reader fullscreen' }).click();

    await expect(page.locator('.reader__item')).toHaveClass(/reader__item--fullscreen/);
    await expect(page.locator('main')).toHaveAttribute('data-reader-fullscreen', 'true');
    const preview = page.locator('.reader-card--vk .reader-card__preview');
    const imageSurface = preview.locator('.reader-card__image-surface');
    const image = imageSurface.locator('img');
    await expect(preview).toBeVisible();
    await expect(preview).toHaveCSS('overflow', 'hidden');
    await expect(preview).toHaveCSS('border-radius', '12px');
    await expect(preview).toHaveCSS('clip-path', 'inset(0px round 12px)');
    await expect(imageSurface).toBeVisible();
    await expect(imageSurface).toHaveCSS('overflow', 'hidden');
    await expect(imageSurface).toHaveCSS('border-radius', '12px');
    const surfaceBox = await measureBox(imageSurface);
    const imageBox = await measureBox(image);
    expect(Math.abs(surfaceBox.width - imageBox.width)).toBeLessThan(2);
    expect(Math.abs(surfaceBox.height - imageBox.height)).toBeLessThan(2);
    const clipsTopCorners = await imageSurface.evaluate((element) => {
      const bounds = element.getBoundingClientRect();
      return [bounds.left + 1, bounds.right - 1].every((x) => {
        const target = document.elementFromPoint(x, bounds.top + 1);
        return !target || !element.contains(target);
      });
    });
    expect(clipsTopCorners).toBe(true);
  });

  test('expands a landscape VK image to the fullscreen card width', async ({ page }) => {
    await mockItemSnapshot(page, [{
      id: 24,
      feed_id: 567,
      link: 'https://vk.com/wall-123_789',
      title: '36 студия',
      text: '<img src="https://example.com/vk-landscape.jpg"><br>Post description',
    }]);
    await mockSolidImage(page, 'https://example.com/vk-landscape.jpg', 640, 360, '#551044');
    await mockOpenGraphPreview(page, {
      url: 'https://vk.com/wall-123_789',
      title: '36 студия',
      image: 'https://example.com/vk-landscape.jpg',
      siteName: 'VK',
      type: 'article',
    });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/reader');

    const preview = page.locator('.reader-card--vk .reader-card__preview');
    const image = preview.locator('img');
    await expect(image).toBeVisible();
    const regularBox = await measureBox(image);

    await page.getByRole('button', { name: 'Open Reader fullscreen' }).click();
    await expect(page.locator('#main').getByRole('button', { name: 'Exit Reader fullscreen' })).toBeVisible();
    const fullscreenBox = await measureBox(image);

    expect(fullscreenBox.width).toBeGreaterThan(regularBox.width);
    expect(fullscreenBox.width).toBeGreaterThan(900);
    expect(fullscreenBox.height).toBeGreaterThan(400);
    await expect(preview).toHaveCSS('border-radius', '12px');
    await expect(image).toHaveCSS('object-fit', 'contain');
    const fullscreenPreviewBox = await measureBox(preview);
    const fullscreenCopyBox = await measureBox(page.locator('.reader-card--vk .reader-card__copy'));
    expect(fullscreenPreviewBox.height).toBeGreaterThanOrEqual(fullscreenBox.height);
    await expect(image).toHaveCSS('border-radius', '12px');
    await expect(image).toHaveCSS('clip-path', 'inset(0px round 12px)');
    expect(fullscreenCopyBox.y).toBeGreaterThanOrEqual(
      fullscreenPreviewBox.y + fullscreenPreviewBox.height,
    );
  });

  test('uses the reader width for VK video embeds', async ({ page }) => {
    await mockItemSnapshot(page, [{
      id: 25,
      feed_id: 567,
      link: 'https://vk.com/video-123_456',
      title: 'VK video',
      text: 'Video description',
    }]);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/reader');

    const card = page.locator('.reader-card--vk');
    const player = card.locator('.reader-card__preview--video');
    await expect(player).toBeVisible();
    const cardBox = await measureBox(card);
    const actionsBox = await measureBox(page.locator('.reader__actions'));

    expect(cardBox.width).toBeGreaterThan(600);
    expect(Math.abs(cardBox.width - actionsBox.width)).toBeLessThan(2);

    await page.getByRole('button', { name: 'Open Reader fullscreen' }).click();
    const clipsTopCorner = await page.evaluate(() => {
      const preview = document.querySelector<HTMLElement>('.reader-card--vk .reader-card__preview--video');
      if (!preview) return false;
      const bounds = preview.getBoundingClientRect();
      const cornerTarget = document.elementFromPoint(bounds.left + 1, bounds.top + 1);
      return !cornerTarget || !preview.contains(cornerTarget);
    });
    const fullscreenGap = await page.evaluate(() => {
      const media = document.querySelector('.reader-card--vk .reader-card__preview--video :is(video, iframe)')
        ?.getBoundingClientRect();
      const copy = document.querySelector('.reader-card--vk .reader-card__copy')
        ?.getBoundingClientRect();
      return media && copy ? copy.top - media.bottom : null;
    });
    expect(clipsTopCorner).toBe(true);
    expect(fullscreenGap).not.toBeNull();
    expect(fullscreenGap!).toBeGreaterThanOrEqual(0);
    expect(fullscreenGap!).toBeLessThanOrEqual(24);
  });

  test('overlays the headline on a landscape photo without blocking the preview', async ({ page }) => {
    const link = 'https://example.com/car.jpg';
    const title = 'BMW und Mini bringen Apple Music ohne Smartphone ins Auto';
    await mockItemSnapshot(page, [{ id: 21, feed_id: 4, link, title, text: '' }]);
    await mockSolidImage(page, link, 946, 643, '#eee');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/reader');
    const heading = page.getByRole('heading', { name: title });
    await expect(heading).toBeVisible();

    for (const fullscreen of [false, true]) {
      if (fullscreen) {
        await page.setViewportSize({ width: 1600, height: 900 });
        await page.getByRole('button', { name: 'Open Reader fullscreen' }).click();
        await expect(page.locator('.reader__item--fullscreen')).toBeVisible();
      }
      await expect.poll(() => heading.evaluate((element) => {
        const image = document.querySelector('.reader-card__preview img')!.getBoundingClientRect();
        const text = element.getBoundingClientRect();
        const target = document.elementFromPoint(text.left + 5, text.bottom - 5);
        return text.left > image.left && text.right < image.right
          && text.top >= image.top && text.bottom < image.bottom
          && text.bottom > image.top + image.height * 0.8
          && Boolean(target?.closest('.reader-card__preview'));
      })).toBe(true);
    }
  });

  test('allows scrolling an oversized headline on a narrow screen', async ({ page }) => {
    const link = 'https://example.com/banner.jpg';
    const title = 'An unusually long headline '.repeat(12).trim();
    await mockItemSnapshot(page, [{ id: 21, feed_id: 4, link, title, text: '' }]);
    await mockSolidImage(page, link, 960, 400, '#eee');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/reader');
    const copy = page.locator('.reader-card__copy');
    await expect(copy.locator('h2')).toHaveCSS('pointer-events', 'auto');
    await copy.hover();
    await page.mouse.wheel(0, 100);
    await expect.poll(() => copy.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  });

  test('keeps regular image cards and review actions inside fullscreen', async ({ page }) => {
    await mockItemSnapshot(page, [{
      id: 21,
      feed_id: 4,
      link: 'https://example.com/poster.jpg',
      title: 'A long image title that should wrap inside the fullscreen reader',
      text: '',
    }]);
    await mockSolidImage(page, 'https://example.com/poster.jpg', 900, 1000, '#a6e3a1');
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/reader');

    await expect(page.locator('.reader-card__preview img')).toBeVisible();
    await page.getByRole('button', { name: 'Open Reader fullscreen' }).click();
    await expect(page.locator('#main').getByRole('button', { name: 'Exit Reader fullscreen' })).toBeVisible();
    await expect(page.locator('.reader-card__preview')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(page.locator('.reader-card__preview')).toHaveCSS('border-top-width', '0px');
    await expect(page.locator('.reader-card__preview img')).toHaveCSS('border-radius', '22px');

    const bounds = await page.evaluate(() => {
      const item = document.querySelector<HTMLElement>('.reader__item');
      const actions = document.querySelector<HTMLElement>('.reader__actions');
      const preview = document.querySelector<HTMLElement>('.reader-card__preview');
      const copy = document.querySelector<HTMLElement>('.reader-card__copy');
      const previewBox = preview?.getBoundingClientRect();
      return {
        documentWidth: document.documentElement.scrollWidth,
        viewportWidth: window.innerWidth,
        itemRight: item?.getBoundingClientRect().right ?? 0,
        actionsRight: actions?.getBoundingClientRect().right ?? 0,
        itemLeft: item?.getBoundingClientRect().left ?? 0,
        actionsLeft: actions?.getBoundingClientRect().left ?? 0,
        itemWidth: item?.getBoundingClientRect().width ?? 0,
        actionsWidth: actions?.getBoundingClientRect().width ?? 0,
        cardWidth: document.querySelector<HTMLElement>('.reader-card')?.getBoundingClientRect().width ?? 0,
        previewWidth: previewBox?.width ?? 0,
        previewHeight: previewBox?.height ?? 0,
        imageWidth: document.querySelector<HTMLElement>('.reader-card__preview img')?.getBoundingClientRect().width ?? 0,
        imageHeight: document.querySelector<HTMLElement>('.reader-card__preview img')?.getBoundingClientRect().height ?? 0,
        imageLeft: document.querySelector<HTMLElement>('.reader-card__preview img')?.getBoundingClientRect().left ?? 0,
        imageRight: document.querySelector<HTMLElement>('.reader-card__preview img')?.getBoundingClientRect().right ?? 0,
        previewRight: previewBox?.right ?? 0,
        previewBottom: previewBox?.bottom ?? 0,
        copyTop: copy?.getBoundingClientRect().top ?? 0,
        actionsBottom: actions?.getBoundingClientRect().bottom ?? 0,
        viewportHeight: window.innerHeight,
        copyLeft: copy?.getBoundingClientRect().left ?? 0,
        copyBottom: copy?.getBoundingClientRect().bottom ?? 0,
        previewTop: previewBox?.top ?? 0,
      };
    });

    expect(bounds.documentWidth).toBeLessThanOrEqual(bounds.viewportWidth);
    expect(bounds.itemRight).toBeLessThanOrEqual(bounds.viewportWidth);
    expect(bounds.actionsRight).toBeLessThanOrEqual(bounds.viewportWidth);
    expect(bounds.actionsWidth).toBe(688);
    expect(bounds.actionsLeft + bounds.actionsWidth / 2).toBe(bounds.viewportWidth / 2);
    expect(Math.abs(bounds.itemWidth - bounds.cardWidth)).toBeLessThan(1);
    expect(bounds.imageWidth).toBeLessThanOrEqual(bounds.previewWidth);
    expect(bounds.imageHeight).toBeLessThanOrEqual(bounds.previewHeight);
    expect(bounds.imageLeft).toBeGreaterThanOrEqual(bounds.previewRight - bounds.previewWidth);
    expect(bounds.imageRight).toBeLessThanOrEqual(bounds.previewRight);
    expect(Math.abs(bounds.imageWidth / bounds.imageHeight - 9 / 10)).toBeLessThan(0.01);
    expect(bounds.actionsBottom).toBeLessThanOrEqual(bounds.viewportHeight);
    expect(bounds.copyLeft).toBeCloseTo(bounds.previewRight - bounds.previewWidth, 0);
    expect(bounds.copyTop).toBeGreaterThanOrEqual(bounds.previewTop);
    expect(bounds.copyTop).toBeLessThan(bounds.previewBottom);
    expect(bounds.copyBottom).toBeCloseTo(bounds.previewBottom, 0);
  });

  test('uses more of the fullscreen stage for Rezka posters', async ({ page }) => {
    const coverUrl = 'https://static.hdrezka.ac/covers/sabrina.jpg';
    await mockItemSnapshot(page, [{
      id: 28,
      feed_id: 4,
      link: 'https://hdrezka.me/series/thriller/28825-sabrina.html',
      title: 'Леденящие душу приключения Сабрины',
      text: `<img src="${coverUrl}">`,
    }]);
    await page.route('**/bff/open-graph?**', (route) => route.fulfill({
      json: {
        url: 'https://hdrezka.me/series/thriller/28825-sabrina.html',
        title: 'Леденящие душу приключения Сабрины',
        description: null,
        image: coverUrl,
        video: null,
        siteName: 'HDrezka',
        type: null,
      },
    }));
    await mockSolidImage(page, coverUrl, 577, 722, '#181825');
    await page.setViewportSize({ width: 2557, height: 1438 });
    await page.goto('/reader');

    const poster = page.locator('.reader-card--rezka .reader-card__preview img');
    await expect(poster).toBeVisible();
    await poster.evaluate((image: HTMLImageElement) => image.decode());
    await page.getByRole('button', { name: 'Open Reader fullscreen' }).click();
    await expect(page.locator('.reader__item')).toHaveClass(/reader__item--fullscreen/);

    const posterBox = await measureBox(poster);
    const actionsBox = await measureBox(page.locator('.reader__actions'));
    expect(posterBox.width).toBeGreaterThanOrEqual(550);
    expect(posterBox.height).toBeGreaterThanOrEqual(820);
    expect(posterBox.height).toBeLessThanOrEqual(1050);
    expect(posterBox.y + posterBox.height).toBeLessThanOrEqual(actionsBox.y);
    expect(actionsBox.y + actionsBox.height).toBeLessThanOrEqual(1438);
    expect(posterBox.width / posterBox.height)
      .toBeCloseTo(577 / 722, 2);
  });

  test('keeps a long Rezka title beside the poster and above fullscreen actions', async ({ page }) => {
    const coverUrl = 'https://static.hdrezka.ac/covers/jojo.jpg';
    const title = 'Невероятные приключения Джоджо: Гонка «Стальной шар» [ТВ-7]';
    await mockItemSnapshot(page, [{
      id: 29,
      feed_id: 4,
      link: 'https://hdrezka.me/animation/adventures/29-jojo.html',
      title,
      text: `<img src="${coverUrl}">`,
    }]);
    await page.route('**/bff/open-graph?**', (route) => route.fulfill({
      json: {
        url: 'https://hdrezka.me/animation/adventures/29-jojo.html',
        title,
        description: null,
        image: coverUrl,
        video: null,
        siteName: 'HDrezka',
        type: null,
      },
    }));
    await mockSolidImage(page, coverUrl, 800, 1200, '#181825');
    await page.setViewportSize({ width: 1920, height: 1280 });
    await page.goto('/reader');
    const poster = page.locator('.reader-card--rezka .reader-card__preview img');
    await expect(poster).toBeVisible();
    await poster.evaluate((image: HTMLImageElement) => image.decode());
    await page.getByRole('button', { name: 'Open Reader fullscreen' }).click();
    await expect(page.locator('.reader__item')).toHaveClass(/reader__item--fullscreen/);

    const bounds = await page.evaluate(() => {
      const image = document.querySelector('.reader-card--rezka .reader-card__preview img')?.getBoundingClientRect();
      const title = document.querySelector('.reader-card--rezka .reader-card__title')?.getBoundingClientRect();
      const actions = document.querySelector('.reader__actions')?.getBoundingClientRect();
      return image && title && actions ? {
        imageRight: image.right,
        imageBottom: image.bottom,
        titleLeft: title.left,
        titleTop: title.top,
        titleBottom: title.bottom,
        actionsTop: actions.top,
        actionsBottom: actions.bottom,
      } : null;
    });
    expect(bounds).not.toBeNull();
    expect(bounds!.imageRight).toBeLessThanOrEqual(bounds!.titleLeft);
    expect(bounds!.titleTop).toBeLessThan(bounds!.imageBottom);
    expect(bounds!.imageBottom).toBeLessThanOrEqual(bounds!.actionsTop);
    expect(bounds!.titleBottom).toBeLessThanOrEqual(bounds!.actionsTop);
    expect(bounds!.actionsBottom).toBeLessThanOrEqual(1280);
  });

  test('reflows controls after rotating from landscape to portrait', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 1024 });
    await page.goto('/reader');

    const player = page.locator('.reader-card__preview--tiktok');
    await expect(player).toBeVisible();
    await page.setViewportSize({ width: 1024, height: 1366 });

    await expect.poll(async () => (await player.boundingBox())?.width).toBeLessThan(600);
    const playerBox = await measureBox(player);
    const commentsButtonBox = await measureBox(page.getByRole('button', { name: 'Show comments' }));

    expect(commentsButtonBox.y).toBeGreaterThanOrEqual(playerBox.y + playerBox.height);
    expect(commentsButtonBox.x + commentsButtonBox.width).toBeLessThanOrEqual(1024);
  });
});
