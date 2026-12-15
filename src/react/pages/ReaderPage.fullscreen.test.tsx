// @vitest-environment jsdom

import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { syncFeedItems } from '../services/feedItems';
import { snapshot } from '../services/feedItems.test.utils';
import { deleteFeedItemById } from '../services/feeds';
import { stubLocalStorage } from '../testUtils';
import { READER_ITEMS as ITEMS, renderReader, resetReaderPageTest } from './ReaderPage.test.utils';

vi.mock('../services/feeds');
vi.mock('../services/feedItems', async () => (await import('../services/feedItems.test.utils')).mockItemSync());
vi.mock('../services/feedItemsCache');
vi.mock('../state/useAuth', () => {
  const auth = { user: { id: 1, name: 'reader' } };
  return { useAuth: () => auth };
});

beforeEach(stubLocalStorage);
afterEach(resetReaderPageTest);

describe('ReaderPage fullscreen', () => {
  it.each([
    ['TikTok', {
      id: 20,
      feedId: 4,
      link: 'https://www.tiktok.com/@creator/video/123',
      title: 'Short video',
      text: '',
    }],
    ['Instagram', {
      id: 21,
      feedId: 5,
      link: 'https://www.instagram.com/p/example/',
      title: 'inst: creator',
      text: '',
    }],
  ] as const)('automatically enters fullscreen for %s on mobile', async (_provider, item) => {
    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(390);
    vi.mocked(syncFeedItems).mockResolvedValue(snapshot([item]));
    const main = document.createElement('main');
    document.body.append(main);
    renderReader('/reader', 'blur', main);

    expect(await screen.findByRole('button', { name: 'Exit Reader fullscreen' })).toBeTruthy();
    expect(document.documentElement.dataset.readerFullscreen).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Exit Reader fullscreen' }));
    await waitFor(() => expect(document.documentElement.dataset.readerFullscreen).toBeUndefined());
  });

  it('updates automatic fullscreen when the viewport crosses the mobile breakpoint', async () => {
    let viewportWidth = 1024;
    vi.spyOn(window, 'innerWidth', 'get').mockImplementation(() => viewportWidth);
    vi.mocked(syncFeedItems).mockResolvedValue(snapshot([{
      id: 20,
      feedId: 4,
      link: 'https://www.tiktok.com/@creator/video/123',
      title: 'Short video',
      text: '',
    }]));
    const main = document.createElement('main');
    document.body.append(main);
    renderReader('/reader', 'blur', main);

    expect(await screen.findByTitle('Video preview for Short video')).toBeTruthy();
    expect(document.documentElement.dataset.readerFullscreen).toBeUndefined();

    viewportWidth = 390;
    fireEvent(window, new Event('resize'));
    await waitFor(() => expect(document.documentElement.dataset.readerFullscreen).toBe('true'));

    viewportWidth = 1024;
    fireEvent(window, new Event('resize'));
    await waitFor(() => expect(document.documentElement.dataset.readerFullscreen).toBeUndefined());

    viewportWidth = 390;
    fireEvent(window, new Event('resize'));
    await waitFor(() => expect(document.documentElement.dataset.readerFullscreen).toBe('true'));

    fireEvent.click(screen.getByRole('button', { name: 'Exit Reader fullscreen' }));
    viewportWidth = 1024;
    fireEvent(window, new Event('resize'));
    viewportWidth = 390;
    fireEvent(window, new Event('resize'));
    expect(document.documentElement.dataset.readerFullscreen).toBeUndefined();
  });

  it('toggles fullscreen with the f keyboard shortcut', async () => {
    vi.mocked(syncFeedItems).mockResolvedValue(snapshot(ITEMS));
    const main = document.createElement('main');
    document.body.append(main);
    renderReader('/reader', 'blur', main);

    expect(await screen.findByText('First story')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'f' });
    await waitFor(() => {
      expect(document.documentElement.dataset.readerFullscreen).toBe('true');
      expect(screen.getByRole('button', { name: 'Exit Reader fullscreen' })).toBeTruthy();
    });

    fireEvent.keyDown(window, { key: 'f' });
    await waitFor(() => {
      expect(document.documentElement.dataset.readerFullscreen).toBeUndefined();
      expect(screen.getByRole('button', { name: 'Open Reader fullscreen' })).toBeTruthy();
    });
  });

  it.each([
    ['keeping', /keep/i, undefined],
    ['deleting', /delete/i, () => vi.mocked(deleteFeedItemById).mockResolvedValue()],
  ] as const)('keeps fullscreen active when %s the current item', async (_action, buttonName, setup) => {
    setup?.();
    vi.mocked(syncFeedItems).mockResolvedValue(snapshot(ITEMS));
    const main = document.createElement('main');
    document.body.append(main);
    renderReader('/reader', 'blur', main);

    expect(await screen.findByText('First story')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'f' });
    await waitFor(() => expect(document.documentElement.dataset.readerFullscreen).toBe('true'));
    fireEvent.click(screen.getByRole('button', { name: buttonName }));

    expect(await screen.findByText('Second story')).toBeTruthy();
    expect(document.documentElement.dataset.readerFullscreen).toBe('true');
    expect(screen.getByRole('button', { name: 'Exit Reader fullscreen' })).toBeTruthy();
  });

  it('keeps review actions in the stable controls row after viewport changes', async () => {
    vi.mocked(syncFeedItems).mockResolvedValue(snapshot([ITEMS[0]]));
    renderReader();
    expect(await screen.findByRole('button', { name: /keep/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /delete/i })).toBeTruthy();
    expect(screen.queryByRole('complementary', { name: 'Feed item actions' })).toBeNull();

    fireEvent(window, new Event('resize'));
    expect(screen.getByRole('button', { name: /keep/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /delete/i })).toBeTruthy();
  });

  it('keeps the controls row unchanged when the fullscreen main scrolls', async () => {
    const main = document.createElement('main');
    document.body.append(main);
    vi.mocked(syncFeedItems).mockResolvedValue(snapshot([ITEMS[0]]));
    renderReader('/reader', 'blur', main);

    expect(await screen.findByRole('button', { name: /keep/i })).toBeTruthy();
    fireEvent.scroll(main);
    expect(screen.getByRole('button', { name: /keep/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /delete/i })).toBeTruthy();
  });
});
