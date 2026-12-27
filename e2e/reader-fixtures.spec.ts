import { expect, test } from '@playwright/test';
import { writeFile, unlink } from 'node:fs/promises';
import { measureBox } from './mockReader';

test('opens an actual reader item without using saved credentials or remote APIs', async ({ page, baseURL }) => {
  const origin = new URL('/', baseURL).origin;
  const remoteRequests: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.origin !== origin || /^\/(api|bff)\//.test(url.pathname)) {
      remoteRequests.push(url.href);
    }
  });
  await page.addInitScript(() => {
    localStorage.setItem('gkfeed.credentials', JSON.stringify({ username: 'existing-user', password: 'existing-secret' }));
    localStorage.setItem('gkfeed.theme', 'dark');
    Object.defineProperty(window, 'originalStorage', { value: localStorage });
  });
  await page.goto('/reader?fixture=text&view=review');
  await expect(page).toHaveURL(/\/__verify\/text\/reader\?view=review$/);
  await expect(page.getByRole('heading', { name: 'Reader text fixture' })).toBeVisible();
  expect(await page.evaluate(() => {
    const original = (window as unknown as { originalStorage: Storage }).originalStorage;
    return { credentials: original.getItem('gkfeed.credentials'), theme: original.getItem('gkfeed.theme') };
  })).toEqual({ credentials: JSON.stringify({ username: 'existing-user', password: 'existing-secret' }), theme: 'dark' });
  await page.getByRole('link', { name: 'List', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Open feed Fixture feed 1', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Reader', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Reader text fixture' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Reader text fixture' })).toBeVisible();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Reader text fixture' })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Reader text fixture' })).toBeVisible();
  expect(remoteRequests).toEqual([]);
});

test.describe('Russian Reader priority', () => {
  test.use({ locale: 'ru-RU', viewport: { width: 360, height: 844 } });

  test('fits the label and buttons above the narrow-screen cutoff', async ({ page }) => {
    await page.goto('/__verify/text/reader?view=review');
    const priority = page.locator('.reader__feed-priority');
    const label = priority.getByText('Приоритет', { exact: true });
    const checkPriority = async () => {
      await expect(label).toBeVisible();
      await expect(priority.getByRole('button', { name: 'Понизить приоритет фида #1' })).toBeVisible();
      await expect(priority.getByRole('button', { name: 'Повысить приоритет фида #1' })).toBeVisible();
      expect(await priority.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    };

    await expect(priority.getByRole('button')).toHaveCount(2);
    await expect(label).toBeHidden();
    await page.setViewportSize({ width: 361, height: 844 });
    await checkPriority();
    await page.getByRole('button', { name: 'Открыть чтение во весь экран' }).click();
    await expect(page.locator('main[data-reader-fullscreen="true"]')).toBeVisible();
    await checkPriority();
  });
});

test('renders a custom raw API item from a JSON file', async ({ page }) => {
  const name = `custom-${test.info().workerIndex}.local`;
  const path = `dev/reader-fixtures/${name}.json`;
  await writeFile(path, JSON.stringify({
    id: 90210, feed_id: 42, link: 'https://vk.com/wall-42_90210',
    title: 'A specific custom mock item', text: '<p>Custom body from a JSON file.</p>',
  }));
  try {
    await page.goto(`/__verify/${name}/reader`);
    await expect(page.getByRole('heading', { name: 'A specific custom mock item' })).toBeVisible();
    await expect(page.getByText('Custom body from a JSON file.', { exact: true })).toBeVisible();
  } finally {
    await unlink(path);
  }
});

test('keeps a Telegram caption aligned with its photo in review and fullscreen', async ({ page }) => {
  const name = `telegram-caption-${test.info().workerIndex}.local`;
  const path = `dev/reader-fixtures/${name}.json`;
  await writeFile(path, JSON.stringify({
    id: 90211, feed_id: 42, link: 'https://t.me/example/90211',
    title: 'Telegram photo',
    text: '<img src="{{origin}}/__fixtures/assets/square-1.svg"><p>A short caption.</p>',
  }));
  try {
    await page.setViewportSize({ width: 2560, height: 1440 });
    await page.goto(`/__verify/${name}/reader?view=review`);
    const photo = page.getByRole('img', { name: 'Telegram photo (1/1)' });
    await expect(photo).toBeVisible();
    await expect(photo).toHaveCSS('border-radius', '22px');
    await expect.poll(() => photo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    const caption = page.getByText('A short caption.', { exact: true });

    const expectAlignedCaption = async () => {
      await expect(caption).toBeVisible();
      const photoBounds = (await photo.boundingBox())!;
      const captionBounds = (await caption.boundingBox())!;
      const gap = captionBounds.y - (photoBounds.y + photoBounds.height);
      expect(gap).toBeGreaterThanOrEqual(0);
      expect(gap).toBeLessThanOrEqual(12);
      expect(Math.abs(captionBounds.x - photoBounds.x)).toBeLessThanOrEqual(1);
    };

    await expectAlignedCaption();
    await page.locator('nav').getByRole('button', { name: 'Open Reader fullscreen' }).click();
    await expect(page.locator('main')).toHaveAttribute('data-reader-fullscreen', 'true');
    await expectAlignedCaption();
  } finally {
    await unlink(path);
  }
});

test('fails visibly for a missing fixture instead of loading real data', async ({ page }) => {
  await page.goto('/__verify/does-not-exist/reader');
  await expect(page.getByRole('alert')).toHaveText('Reader fixture "does-not-exist" was not found.');
  await expect(page.getByRole('heading', { name: 'Reader', exact: true })).toHaveCount(0);
});

test('serves deterministic gallery and video assets', async ({ page }) => {
  await page.goto('/__verify/vk-gallery/reader');
  const gallery = page.locator('.reader-card__vk-carousel');
  const image = gallery.locator('img');
  await expect(gallery).toHaveCSS('border-radius', '12px');
  await expect(image).toHaveCSS('clip-path', 'inset(0px round 12px)');
  await expect(page.locator('.reader-card--vk .reader-card__copy')).toHaveCSS('border-radius', '12px');
  await expect(image).toHaveAttribute('src', /square-1\.svg$/);
  await gallery.getByRole('button', { name: 'Next slide' }).click();
  await expect(image).toHaveAttribute('src', /square-2\.svg$/);
  await expect(gallery.getByText('2 / 3')).toBeVisible();
  await page.goto('/__verify/video/reader');
  const video = page.locator('video');
  await expect(video).toBeVisible();
  await expect.poll(() => video.evaluate((element) => (element as HTMLVideoElement).readyState)).toBeGreaterThanOrEqual(2);
  expect(await video.evaluate((element) => {
    const media = element as HTMLVideoElement;
    return { width: media.videoWidth, height: media.videoHeight, duration: media.duration };
  }))
    .toEqual({ width: 480, height: 270, duration: 3 });
});

test('plays the prefetched Instagram story after Keep with one no-store media request', async ({ page }) => {
  const files = ['/files/fixture-story-current', '/files/fixture-story-next'];
  await page.route('**/__fixtures/story-prefetch.local.json', (route) => route.fulfill({
    json: {
      // Keep applies to the whole feed, so the next story needs a different feed.
      items: files.map((file, index) => ({
        id: 2 - index, feed_id: 42 + index, link: `{{origin}}${file}`, title: 'inst: fixture story', text: '',
      })),
    },
  }));
  const nextStoryRequests: string[] = [];
  await page.route('**/files/fixture-story-*', (route) => {
    if (new URL(route.request().url()).pathname === files[1]) {
      nextStoryRequests.push(route.request().method());
    }
    return route.fulfill({
      path: 'dev/reader-fixtures/assets/sample.webm',
      contentType: 'video/webm',
      headers: { 'cache-control': 'no-store' },
    });
  });

  await page.goto('/__verify/story-prefetch.local/reader?view=review');
  const video = page.locator('.reader-card video');
  await expect(video).toHaveAttribute('src', /\/files\/fixture-story-current$/);
  await expect.poll(() => nextStoryRequests.length).toBe(1);
  await page.getByRole('button', { name: 'Keep', exact: true }).click();
  await expect(video).toHaveAttribute('src', /\/files\/fixture-story-next$/);
  await expect.poll(() => video.evaluate((media: HTMLVideoElement) => media.currentTime)).toBeGreaterThan(0);
  expect(nextStoryRequests).toEqual(['GET']);
});

test('mobile fullscreen aligns secondary controls above the fixed decision buttons', async ({ page }) => {
  const footer = page.locator('.reader__item--fullscreen > .reader__footer');
  for (const width of [320, 360, 361, 390, 560]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/__verify/text/reader?view=review');
    await expect(page.getByRole('heading', { name: 'Reader text fixture' })).toBeVisible();
    await page.locator('nav').getByRole('button', { name: 'Open Reader fullscreen' }).click();
    await expect(footer.locator('.reader__share')).toBeVisible();

    const send = await measureBox(footer.locator('.reader__share'));
    const priority = footer.locator('.reader__feed-priority');
    const picker = await measureBox(priority);
    const keep = await measureBox(footer.getByRole('button', { name: 'Keep', exact: true }));
    const remove = await measureBox(footer.getByRole('button', { name: 'Delete', exact: true }));

    expect(picker.x - send.x - send.width).toBe(8);
    expect(send.width).toBe(picker.width);
    for (const [secondary, primary] of [[send, keep], [picker, remove]]) {
      expect(secondary.x).toBe(primary.x);
      expect(secondary.width).toBe(primary.width);
      expect(secondary.height).toBeLessThan(primary.height);
      expect(secondary.y + secondary.height).toBeLessThan(primary.y);
      expect(primary.y + primary.height).toBe(844 - 12);
    }
    expect(await priority.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);

    await page.locator('main').getByRole('button', { name: 'Exit Reader fullscreen' }).click();
    await expect(page.locator('main')).not.toHaveAttribute('data-reader-fullscreen', 'true');
  }
});

test('scrolls the entire Telegram card while keeping fullscreen actions fixed', async ({ page }) => {
  const name = `telegram-fullscreen-${test.info().workerIndex}.local`;
  const path = `dev/reader-fixtures/${name}.json`;
  await writeFile(path, JSON.stringify({
    id: 90211,
    feed_id: 42,
    link: 'https://t.me/fixture/90211',
    title: 'Telegram photo post',
    text: '<img src="{{origin}}/__fixtures/assets/square-1.svg">' + Array.from({ length: 36 }, (_, index) =>
      `<p>Paragraph ${index + 1} of a long Telegram caption.</p>`).join(''),
  }));
  try {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto(`/__verify/${name}/reader?view=review`);
    const photo = page.locator('.reader-card__vk-carousel img');
    await expect(photo).toBeVisible();
    await photo.evaluate((image: HTMLImageElement) => image.decode());
    await page.getByRole('button', { name: 'Open Reader fullscreen' }).click();

    const card = page.getByRole('article', { name: 'Telegram post' });
    const footer = page.locator('.reader__footer');
    const actions = page.locator('.reader__actions');
    const status = page.locator('.reader__count-row');
    const keep = actions.getByRole('button', { name: 'Keep', exact: true });
    const remove = actions.getByRole('button', { name: 'Delete', exact: true });
    await expect(card).toHaveAttribute('tabindex', '0');
    const originalFooter = await footer.boundingBox();
    const originalActions = await actions.boundingBox();
    const originalStatus = await status.boundingBox();
    const originalPhoto = await photo.boundingBox();
    expect(originalActions).toEqual({ x: 339, y: 688, width: 688, height: 52 });
    expect(originalStatus).toEqual({ x: 339, y: 636, width: 688, height: 38 });
    const keepBox = await keep.boundingBox();
    const deleteBox = await remove.boundingBox();
    expect(keepBox?.width).toBe(deleteBox?.width);
    expect(keepBox?.height).toBe(deleteBox?.height);

    await page.locator('.reader-card__vk-carousel-link').hover();
    await page.mouse.wheel(0, 180);
    await expect.poll(async () => (await photo.boundingBox())?.y).toBeLessThan(originalPhoto!.y);
    expect(await page.locator('.telegram-post__content').evaluate((element) => element.scrollHeight - element.clientHeight)).toBe(0);

    await card.focus();
    await page.keyboard.press('End');
    await expect.poll(() => card.evaluate((element) => element.scrollHeight - element.clientHeight - element.scrollTop)).toBeLessThan(1);
    await expect(page.locator('.telegram-post__channel')).toBeInViewport();
    expect(await page.locator('.reader').evaluate((element) => element.scrollTop)).toBe(0);
    expect(await footer.boundingBox()).toEqual(originalFooter);
    expect(await actions.boundingBox()).toEqual(originalActions);
    expect(await status.boundingBox()).toEqual(originalStatus);
    await page.keyboard.press('Home');
    await expect.poll(() => card.evaluate((element) => element.scrollTop)).toBe(0);
    await page.keyboard.press('Tab');
    await expect(page.locator('.reader-card__vk-carousel-link')).toBeFocused();
    await keep.click();
    await expect(page.getByRole('button', { name: 'Reset kept items' })).toBeVisible();
    expect(await footer.boundingBox()).toEqual(originalFooter);
    await page.locator('main').getByRole('button', { name: 'Exit Reader fullscreen' }).click();
    await expect(card).toHaveCount(0);
    await expect(actions).toHaveCSS('position', 'static');
  } finally {
    await unlink(path);
  }
});

test('mobile review aligns Send and feed priority with Keep and Delete', async ({ page }) => {
  await page.goto('/__verify/text/reader?view=review');
  await expect(page.locator('.reader__count-row .reader__share')).toBeVisible();

  for (const width of [320, 360, 361, 390, 560]) {
    await page.setViewportSize({ width, height: 844 });
    const send = (await page.locator('.reader__count-row .reader__share').boundingBox())!;
    const priority = page.locator('.reader__count-row .reader__feed-priority');
    const picker = (await priority.boundingBox())!;
    const keep = (await page.getByRole('button', { name: 'Keep', exact: true }).boundingBox())!;
    const remove = (await page.getByRole('button', { name: 'Delete', exact: true }).boundingBox())!;

    expect(picker.x - send.x - send.width).toBe(8);
    expect(send.width).toBe(picker.width);
    for (const [secondary, primary] of [[send, keep], [picker, remove]]) {
      expect(secondary.x).toBe(primary.x);
      expect(secondary.width).toBe(primary.width);
      expect(secondary.height).toBeLessThan(primary.height);
    }
    expect(await priority.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  }
});
