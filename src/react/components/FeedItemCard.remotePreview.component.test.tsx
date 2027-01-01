// @vitest-environment jsdom

import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { makeOpenGraphPreview } from '../../../dev/previewTestFixtures';
import { getArticlePreview, getPreview, preloadProviderCards, renderFeedItem } from './FeedItemCard.component.testUtils';

preloadProviderCards('reddit', 'vk');

describe('FeedItemCard remote and feed previews', () => {
  it.each([null, 'https://example.com/cover.jpg'])('shows a SoundCloud track description and permalink with cover %s', async (image) => {
    const link = 'https://soundcloud.com/vgetnyl/ivycraft-tajp-trek';
    const title = 'Ivycraft';
    const text = 'Track description from the feed.';
    getPreview.mockResolvedValue({
      url: link, title, description: null, image, video: null, siteName: 'SoundCloud', type: 'music.song', providerData: null,
    });

    renderFeedItem({ link, title, text });

    const heading = await screen.findByRole('heading', { name: title });
    expect(within(heading).getByRole('link').getAttribute('href')).toBe(link);
    expect(screen.getByText(text)).toBeTruthy();
  });

  it('keeps the Boosty title linked when an item with empty text has a cover', async () => {
    const link = 'https://boosty.to/2hidden/posts/447585f3-52b5-48ac-9f19-e3ed386375a3';
    const title = 'Public video on Boosty';
    getPreview.mockResolvedValue({
      url: link, title: 'Open Graph title', description: null, image: 'https://example.com/cover.jpg',
      video: null, siteName: 'Boosty', type: 'article', providerData: null,
    });

    renderFeedItem({ link, title, text: '' });

    expect(await screen.findByAltText('Preview for Open Graph title')).toBeTruthy();
    const heading = screen.getByRole('heading', { name: title });
    expect(within(heading).getByRole('link').getAttribute('href')).toBe(link);
    expect(within(heading).getByRole('link').getAttribute('target')).toBe('_blank');
  });

  it('opens an article preview inside the site when its cover is clicked', async () => {
    getPreview.mockResolvedValue(makeOpenGraphPreview({
      url: 'https://trashbox.ru/link/cloudflare-os',
      title: 'Cloudflare OS',
      description: 'Описание статьи',
      image: 'https://trashbox.ru/images/cloudflare.webp',
      siteName: 'Trashbox.ru',
      type: 'article',
    }));
    getArticlePreview.mockResolvedValue({
      url: 'https://trashbox.ru/link/cloudflare-os',
      title: 'Cloudflare OS',
      byline: 'Svidetel',
      excerpt: null,
      blocks: [{ type: 'paragraph', text: 'Полный текст статьи.' }],
    });

    renderFeedItem({
      link: 'https://trashbox.ru/link/cloudflare-os',
      title: 'Cloudflare OS',
    });

    const cover = await screen.findByAltText('Preview for Cloudflare OS');
    fireEvent.click(cover);

    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(screen.getByText('Полный текст статьи.')).toBeTruthy();
    expect(getArticlePreview).toHaveBeenCalledWith(
      'https://trashbox.ru/link/cloudflare-os',
      expect.any(AbortSignal),
    );
  });

  it('keeps Reddit discussions without showing the default logo from metadata or feed HTML', async () => {
    const link = 'https://www.reddit.com/r/example/comments/abc123/post/';
    const image = 'https://www.redditstatic.com/new-icon.png?v=2';
    getPreview.mockResolvedValue(makeOpenGraphPreview({
      url: link, title: 'Text post', image, video: null, siteName: 'Reddit',
      providerData: {
        provider: 'reddit', status: 'active', author: 'alice', body: 'Post body',
        comments: [{ author: 'bob', text: 'Comment', depth: 0 }],
      },
    }));

    renderFeedItem({ link, text: `<img src="${image}">` });

    expect(await screen.findByText('Post body')).toBeTruthy();
    expect(screen.getByText('Comment')).toBeTruthy();
    expect(document.querySelector('.reader-card__preview')).toBeNull();
  });

  it('shows the Reddit post title beneath a generated preview', async () => {
    getPreview.mockResolvedValue(makeOpenGraphPreview({
      url: 'https://www.reddit.com/r/neovim/comments/abc123/post/',
      title: 'Reddit post',
      image: '/bff/reddit-preview-image?url=encoded',
      siteName: 'Reddit',
      type: 'website',
    }));

    renderFeedItem({
      link: 'https://www.reddit.com/r/neovim/comments/abc123/post/',
      title: 'Duplicated Reddit title',
    });

    const image = await screen.findByAltText('Preview for Reddit post');
    expect(image.closest('.reader-card--image-preview')).toBeTruthy();
    expect(image.closest('.reader-card--reddit-preview')).toBeTruthy();
    expect(screen.queryByText('reddit.com')).toBeNull();
    expect(screen.queryByText('Feed #2')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Duplicated Reddit title' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Reddit post' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Reddit post' }).getAttribute('href'))
      .toBe('https://www.reddit.com/r/neovim/comments/abc123/post/');
    expect(screen.queryByText(/read original/i)).toBeNull();
  });

  it('renders Reddit-hosted videos from Open Graph metadata', async () => {
    getPreview.mockResolvedValue(makeOpenGraphPreview({
      url: 'https://www.reddit.com/r/example/comments/abc123/post/',
      title: 'Reddit video',
      image: '/bff/reddit-preview-image?url=encoded',
      video: 'https://v.redd.it/video123',
      siteName: 'Reddit',
      type: 'video',
    }));

    renderFeedItem({
      link: 'https://www.reddit.com/r/example/comments/abc123/post/',
      text: '<img src="https://share.redd.it/preview/post/abc123">',
    });

    const video = await screen.findByLabelText('Video preview for Reddit video');
    expect(video.tagName).toBe('VIDEO');
    expect(video.getAttribute('src')).toBe('https://v.redd.it/video123');
    expect(video.getAttribute('poster')).toBe('/bff/reddit-preview-image?url=encoded');
    expect(video.closest('.reader-card--reddit-preview')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Reddit video' })).toBeTruthy();
    fireEvent.error(video);
    expect(screen.getByRole('heading', { name: 'Reddit video' })).toBeTruthy();
    expect(screen.getByAltText('Video preview for Reddit video')).toBeTruthy();
  });

  it('replaces stale Reddit feed media with an image-sized deleted-post message without a title', async () => {
    const link = 'https://www.reddit.com/r/omarchy/comments/abc123/post/';
    getPreview.mockResolvedValue(makeOpenGraphPreview({
      url: link,
      siteName: 'Reddit',
      providerData: { provider: 'reddit', status: 'deleted' },
    }));

    renderFeedItem({
      link,
      title: 'Omarchy now enforces Kill sudo?',
      text: '<img src="https://share.redd.it/preview/post/abc123">',
    });

    expect((await screen.findByRole('alert')).textContent).toContain('Post deleted');
    expect(screen.getByRole('link', { name: link }).getAttribute('href')).toBe(link);
    expect(screen.queryByRole('heading', { name: 'Omarchy now enforces Kill sudo?' })).toBeNull();
    expect(document.querySelector('.reader-card__copy')).toBeNull();
    expect(document.querySelector('.reader-card--image-preview.reader-card--reddit-deleted')).toBeTruthy();
    expect(document.querySelector('.reader-card img, .reader-card video, [data-preview-preloader]')).toBeNull();
    expect(document.querySelector('.reader-card--reddit-preview')).toBeNull();
  });

  it('does not call the BFF when the feed content contains an image', () => {
    renderFeedItem({ text: '<img src="https://example.com/feed-cover.jpg">' });

    expect(screen.getByAltText('Preview for Story').getAttribute('src'))
      .toBe('https://example.com/feed-cover.jpg');
    expect(getPreview).not.toHaveBeenCalled();
  });

  it('replaces a small Rezka feed image with the original remote cover', async () => {
    const remotePreview = makeOpenGraphPreview({
      url: 'https://rezka.ag/films/drama/123-story.html',
      title: 'Story',
      description: 'История о втором шансе',
      image: 'https://static.hdrezka.ac/covers/original.jpg',
      siteName: 'HDrezka',
      type: 'video.movie',
      providerData: {
        provider: 'rezka' as const,
        details: [
          { label: 'Рейтинги', value: 'IMDb: 8.1 (217 644) Кинопоиск: 7.90 (103 999)' },
          { label: 'Страна', value: 'Россия' },
          { label: 'Жанр', value: 'Комедия, Драма, Русские' },
          { label: 'Из серии', value: 'Сериалы Start, Сериалы NETFLIX, Сериалы ТНТ' },
          { label: 'Дата выхода', value: '26 октября 2026 года' },
        ],
      },
    });
    let resolvePreview!: (value: typeof remotePreview) => void;
    getPreview.mockReturnValue(new Promise((resolve) => { resolvePreview = resolve; }));

    renderFeedItem({
      link: 'https://hdrezka.me/films/drama/123-story.html',
      text: '<img src="https://static.hdrezka.ac/covers/thumbnail.jpg">',
    });

    expect((await screen.findByAltText('Preview for Story')).getAttribute('src'))
      .toBe('https://static.hdrezka.ac/covers/thumbnail.jpg');
    await act(async () => resolvePreview(remotePreview));
    await waitFor(() => expect(document.querySelector('[data-preview-preloader]')).toBeTruthy());
    fireEvent.load(document.querySelector('[data-preview-preloader]')!);
    expect(screen.getByAltText('Preview for Story').getAttribute('src'))
      .toBe('https://static.hdrezka.ac/covers/original.jpg');
    expect(screen.getByAltText('Preview for Story').closest('.reader-card--rezka')).toBeTruthy();
    expect(screen.getByText('История о втором шансе')).toBeTruthy();
    expect(screen.queryByText('Страна')).toBeNull();
    expect(screen.queryByText('Россия')).toBeNull();
    expect(screen.getByRole('list', { name: 'Жанр' })).toBeTruthy();
    const ratings = within(screen.getByRole('list', { name: 'Рейтинги' })).getAllByRole('listitem');
    expect(ratings.map((badge) => badge.textContent)).toEqual(['IMDb 8.1', 'Кинопоиск 7.90']);
    expect(ratings[0]?.classList.contains('reader-card__rezka-badge--imdb')).toBe(true);
    expect(ratings[1]?.classList.contains('reader-card__rezka-badge--kinopoisk')).toBe(true);
    expect(screen.getByText('26 октября 2026 года').previousElementSibling?.textContent).toBe('Story');
    expect(screen.getByText('Драма')).toBeTruthy();
    expect(screen.getByText('Комедия')).toBeTruthy();
    expect(screen.getByText('Русские').classList.contains('reader-card__rezka-badge--russian')).toBe(true);
    const series = within(screen.getByRole('list', { name: 'Из серии' })).getAllByRole('listitem');
    expect(series.map((badge) => badge.textContent)).toEqual(['Сериалы START', 'Сериалы NETFLIX', 'Сериалы ТНТ']);
    expect(series[0]?.classList.contains('reader-card__rezka-badge--start')).toBe(true);
    expect(getPreview).toHaveBeenCalledWith(
      'https://hdrezka.me/films/drama/123-story.html',
      expect.any(AbortSignal),
    );

    fireEvent.error(screen.getByAltText('Preview for Story'));
    expect(screen.getByAltText('Preview for Story').getAttribute('src'))
      .toBe('https://static.hdrezka.ac/covers/thumbnail.jpg');
  });

  it('replaces a cropped VK feed image while keeping the channel and post description', async () => {
    const remotePreview = makeOpenGraphPreview({
      url: 'https://vk.com/wall-123_456',
      title: 'Рифмы и Панчи',
      image: 'https://example.com/vk-original.jpg',
      siteName: 'VK',
      type: 'article',
    });
    let resolvePreview!: (value: typeof remotePreview) => void;
    getPreview.mockReturnValue(new Promise((resolve) => { resolvePreview = resolve; }));

    renderFeedItem({
      link: 'https://vk.com/wall-123_456',
      title: 'Рифмы и Панчи',
      text: '<p>Новый пост сообщества</p><img src="https://example.com/vk-cropped.jpg">',
    });

    const visibleImage = await screen.findByAltText('Preview for Рифмы и Панчи');
    expect(visibleImage.getAttribute('src'))
      .toBe('https://example.com/vk-cropped.jpg');
    await act(async () => resolvePreview(remotePreview));
    await waitFor(() => expect(document.querySelector('[data-preview-preloader]')).toBeTruthy());
    expect(screen.getByAltText('Preview for Рифмы и Панчи')).toBe(visibleImage);
    expect(visibleImage.getAttribute('src')).toBe('https://example.com/vk-cropped.jpg');
    fireEvent.load(document.querySelector('[data-preview-preloader]')!);
    expect(screen.getByAltText('Preview for Рифмы и Панчи')).toBe(visibleImage);
    expect(visibleImage.getAttribute('src'))
      .toBe('https://example.com/vk-original.jpg');
    expect(screen.getByRole('heading', { name: 'Рифмы и Панчи' })).toBeTruthy();
    expect(screen.getByText('Новый пост сообщества')).toBeTruthy();
    const copy = screen.getByText('Новый пост сообщества').closest('.reader-card__copy');
    expect(copy?.querySelector('.reader-card__description')?.nextElementSibling)
      .toBe(screen.getByRole('heading', { name: 'Рифмы и Панчи' }));
    expect(copy?.querySelector('.reader-card__vk-icon svg')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Рифмы и Панчи' }).getAttribute('href'))
      .toBe('https://vk.com/wall-123_456');
    expect(screen.queryByRole('link', { name: /Open original/i })).toBeNull();
    expect(getPreview).toHaveBeenCalledWith(
      'https://vk.com/wall-123_456',
      expect.any(AbortSignal),
    );

    fireEvent.error(screen.getByAltText('Preview for Рифмы и Панчи'));
    expect(screen.getByAltText('Preview for Рифмы и Панчи').getAttribute('src'))
      .toBe('https://example.com/vk-cropped.jpg');
  });

  it('shows every VK feed photo in a carousel and keeps the post link', async () => {
    getPreview.mockResolvedValue(makeOpenGraphPreview({
      url: 'https://vk.com/wall-187455013_1261115',
      title: 'League of Legends: Wild Rift',
      image: 'https://example.com/original-first.jpg',
      siteName: 'VK',
      type: 'article',
    }));

    renderFeedItem({
      link: 'https://vk.com/wall-187455013_1261115',
      title: 'League of Legends: Wild Rift',
      text: '<img src="https://example.com/first.jpg"><img src="https://example.com/second.jpg"><img src="https://example.com/third.jpg">',
    });

    const image = screen.getByAltText('Preview for League of Legends: Wild Rift (1/3)');
    expect(image.getAttribute('src')).toBe('https://example.com/first.jpg');
    expect(document.querySelector('.reader-card__vk-carousel-link')?.getAttribute('href'))
      .toBe('https://vk.com/wall-187455013_1261115');

    await waitFor(() => expect(document.querySelector('[data-preview-preloader]')).toBeTruthy());
    fireEvent.load(document.querySelector('[data-preview-preloader]')!);
    expect(image.getAttribute('src')).toBe('https://example.com/original-first.jpg');

    fireEvent.click(screen.getByRole('button', { name: 'Next slide' }));
    expect(screen.getByAltText('Preview for League of Legends: Wild Rift (2/3)').getAttribute('src'))
      .toBe('https://example.com/second.jpg');
    screen.getByRole('button', { name: 'Next slide' }).focus();
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByAltText('Preview for League of Legends: Wild Rift (3/3)').getAttribute('src'))
      .toBe('https://example.com/third.jpg');
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(screen.getByAltText('Preview for League of Legends: Wild Rift (2/3)').getAttribute('src'))
      .toBe('https://example.com/second.jpg');
    fireEvent.click(screen.getByRole('button', { name: 'Previous slide' }));
    expect(screen.getByAltText('Preview for League of Legends: Wild Rift (1/3)').getAttribute('src'))
      .toBe('https://example.com/original-first.jpg');
  });

  it('shows VK photos supplied by remote metadata when the feed has one image', async () => {
    getPreview.mockResolvedValue(makeOpenGraphPreview({
      url: 'https://vk.com/wall-1_2',
      title: 'VK album',
      image: 'https://example.com/first.jpg',
      siteName: 'VK',
      type: 'article',
      providerData: {
        provider: 'vk',
        images: ['https://example.com/first.jpg', 'https://example.com/second.jpg'],
      },
    }));

    renderFeedItem({ link: 'https://vk.com/wall-1_2' });
    expect(await screen.findByAltText('Preview for VK album (1/2)')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next slide' }));
    expect(screen.getByAltText('Preview for VK album (2/2)').getAttribute('src'))
      .toBe('https://example.com/second.jpg');
  });

  it('keeps the feed photo when VK original fails to load', async () => {
    getPreview.mockResolvedValue(makeOpenGraphPreview({
      url: 'https://vk.com/wall-1_2',
      title: 'VK album',
      image: 'https://example.com/broken.jpg',
      siteName: 'VK',
      type: 'article',
    }));
    renderFeedItem({
      link: 'https://vk.com/wall-1_2',
      text: '<img src="https://example.com/feed-first.jpg"><img src="https://example.com/second.jpg">',
    });

    await waitFor(() => expect(document.querySelector('[data-preview-preloader]')).toBeTruthy());
    fireEvent.error(document.querySelector('[data-preview-preloader]')!);
    expect(screen.getByAltText('Preview for VK album (1/2)').getAttribute('src'))
      .toBe('https://example.com/feed-first.jpg');
    fireEvent.click(screen.getByRole('button', { name: 'Next slide' }));
    expect(screen.getByAltText('Preview for VK album (2/2)').getAttribute('src'))
      .toBe('https://example.com/second.jpg');
  });

  it('shows the VK channel but not a generic remote description', async () => {
    getPreview.mockResolvedValue(makeOpenGraphPreview({
      url: 'https://vk.com/wall-123_456',
      title: 'Рифмы и Панчи',
      description: 'Описание публикации',
      siteName: 'VK',
      type: 'article',
    }));

    renderFeedItem({
      link: 'https://vk.com/wall-123_456',
      title: 'Рифмы и Панчи',
      text: '',
    });

    expect(await screen.findByRole('heading', { name: 'Рифмы и Панчи' })).toBeTruthy();
    expect(screen.queryByText('Описание публикации')).toBeNull();
    expect(screen.getByRole('link', { name: 'Рифмы и Панчи' }).getAttribute('href'))
      .toBe('https://vk.com/wall-123_456');
    expect(screen.queryByRole('link', { name: /Open original/i })).toBeNull();
    expect(getPreview).toHaveBeenCalled();
  });

  it('shows feed text for a VK post without media', async () => {
    getPreview.mockResolvedValue(makeOpenGraphPreview({
      url: 'https://vk.com/wall-123_456',
      title: 'Рифмы и Панчи',
      description: 'ВКонтакте — универсальное средство для общения',
      siteName: 'VK',
      type: 'article',
    }));

    renderFeedItem({
      link: 'https://vk.com/wall-123_456',
      title: 'Рифмы и Панчи',
      text: '<p>Новый пост сообщества</p>',
    });

    expect(await screen.findByText('Новый пост сообщества')).toBeTruthy();
    expect(screen.queryByText('ВКонтакте — универсальное средство для общения')).toBeNull();
    expect(screen.getByRole('link', { name: 'Рифмы и Панчи' }).getAttribute('href'))
      .toBe('https://vk.com/wall-123_456');
    expect(screen.queryByRole('link', { name: /Open original/i })).toBeNull();
  });

  it('shows a deleted-post preview for a missing VK wall post', async () => {
    getPreview.mockResolvedValue(makeOpenGraphPreview({
      url: 'https://vk.ru/wall-45277565_394259',
      providerData: { provider: 'vk', status: 'deleted' },
    }));

    renderFeedItem({
      link: 'https://vk.com/wall-45277565_394259',
      title: '36 студия | Русские комментарии NFL,NHL,MLB,NBA',
      text: '<p>Старый текст удалённого поста</p>',
    });

    const deletedPreview = await screen.findByRole('link', { name: 'Post deleted' });
    expect(deletedPreview.getAttribute('href')).toBe('https://vk.com/wall-45277565_394259');
    expect(deletedPreview.closest('.reader-card--vk-deleted')).toBeTruthy();
    expect(screen.getByRole('heading', {
      name: '36 студия | Русские комментарии NFL,NHL,MLB,NBA',
    })).toBeTruthy();
    expect(screen.queryByText('Старый текст удалённого поста')).toBeNull();
  });

  it('renders VK images in a media-first card', async () => {
    getPreview.mockResolvedValue(makeOpenGraphPreview({
      url: 'https://vk.com/wall-123_456',
      title: 'Рифмы и Панчи',
      description: 'Описание публикации',
      image: 'https://example.com/vk-cover.jpg',
      siteName: 'VK',
      type: 'article',
    }));

    renderFeedItem({
      link: 'https://vk.com/wall-123_456',
      title: 'Рифмы и Панчи',
      text: '',
    });

    const image = await screen.findByAltText('Preview for Рифмы и Панчи');
    const card = image.closest('.reader-card--vk');
    expect(card).toBeTruthy();
    expect(image.closest('.reader-card__preview')?.parentElement).toBe(card);
    expect(card?.querySelector('.reader-card__copy')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Рифмы и Панчи' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Рифмы и Панчи' }).getAttribute('href'))
      .toBe('https://vk.com/wall-123_456');
    expect(screen.queryByRole('link', { name: /Open original/i })).toBeNull();
  });

  it('renders VK video links in the embedded player', () => {
    renderFeedItem({
      link: 'https://vk.com/video-123_456',
      title: 'VK clip',
      text: 'Описание ролика',
    });

    const player = screen.getByTitle('Video preview for VK clip');
    expect(player.tagName).toBe('IFRAME');
    expect(player.getAttribute('src'))
      .toBe('https://vk.com/video_ext.php?oid=-123&id=456&hd=2&autoplay=0&muted=0');
    expect(player.getAttribute('allow')).toContain('fullscreen');
  });

  it('plays a VK wall video through the first-party proxy', async () => {
    getPreview.mockResolvedValue(makeOpenGraphPreview({
      url: 'https://vk.ru/wall-28905875_36129480',
      title: 'Рифмы и Панчи',
      description: 'Описание ролика',
      image: 'https://iv.okcdn.ru/getVideoPreview?id=123',
      video: 'https://vk.ru/video_ext.php?oid=-28905875&id=456404323&hash=secret',
      siteName: 'VK',
      type: 'article',
    }));

    renderFeedItem({
      link: 'https://vk.com/wall-28905875_36129480',
      title: 'Рифмы и Панчи',
      text: 'ФИДБЭК ПО СВИДАНИЮ',
    });

    const player = await screen.findByLabelText('Video preview for Рифмы и Панчи');
    expect(player.tagName).toBe('VIDEO');
    expect(player.getAttribute('src')).toBe(
      '/bff/vk-video?url=https%3A%2F%2Fvk.ru%2Fvideo_ext.php%3Foid%3D-28905875%26id%3D456404323%26hash%3Dsecret',
    );
    expect(player.getAttribute('poster')).toBe('https://iv.okcdn.ru/getVideoPreview?id=123');
    expect(document.querySelector('.reader-card--vk iframe')).toBeNull();
  });
});
