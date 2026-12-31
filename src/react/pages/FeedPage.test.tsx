// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { deleteFeedById, getFeedById } from '../services/feeds';
import { createStatusError } from '../testUtils';
import { AppProviders } from '../state/AppProviders';
import { FeedPage } from './FeedPage';

vi.mock('../services/feeds');

const NEWS = { id: 1, title: 'News', type: 'rss', url: 'https://example.com/feed.xml' };

async function expectAnnounced(title: string, message: string) {
  const alert = await screen.findByRole('alert');
  expect(within(alert).getByRole('heading', { name: title })).toBeTruthy();
  expect(within(alert).getByText(message)).toBeTruthy();
}

function renderFeedPage(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppProviders>
        <Link to="/feed/2">Next feed</Link>
        <Routes><Route path="/feed/:id" element={<FeedPage />} /></Routes>
      </AppProviders>
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe('FeedPage', () => {
  it('does not offer retry for missing feed routes', async () => {
    renderFeedPage('/feed/0');

    await expectAnnounced('Feed not found', 'It may have been deleted, or the link is wrong.');
    expect(document.querySelector('.state-message--error')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(screen.getByRole('link', { name: 'All feeds' }).getAttribute('href')).toBe('/');
    expect(vi.mocked(getFeedById)).not.toHaveBeenCalled();
  });

  it('announces loading once and hides the placeholder from screen readers', async () => {
    let resolve!: (feed: typeof NEWS) => void;
    vi.mocked(getFeedById).mockReturnValue(new Promise((done) => { resolve = done; }));
    renderFeedPage('/feed/1');

    expect((await screen.findByRole('status')).textContent).toBe('Loading feed source');
    expect(screen.getByRole('link', { name: 'All feeds' })).toBeTruthy();
    expect(document.querySelector('.feed-details__card')?.getAttribute('aria-hidden')).toBe('true');
    expect(screen.queryByRole('heading')).toBeNull();

    resolve(NEWS);
    expect(await screen.findByRole('heading', { name: 'News' })).toBeTruthy();
    expect(document.querySelector('.ui-skeleton')).toBeNull();
  });

  it('offers retry for load failures', async () => {
    vi.mocked(getFeedById)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(NEWS);

    renderFeedPage('/feed/1');

    await expectAnnounced('Could not load this feed', 'Check your connection and try again.');
    expect(document.querySelector('.state-message--error')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'All feeds' }).getAttribute('href')).toBe('/');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('News')).toBeTruthy();
    expect(vi.mocked(getFeedById)).toHaveBeenCalledTimes(2);
  });

  it('shows the shared authentication message and keeps retry for 403', async () => {
    vi.mocked(getFeedById)
      .mockRejectedValueOnce(createStatusError('forbidden', 403))
      .mockResolvedValueOnce(NEWS);

    renderFeedPage('/feed/1');

    await expectAnnounced('Could not load this feed', 'Your session has expired. Please sign in again.');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('News')).toBeTruthy();
    expect(vi.mocked(getFeedById)).toHaveBeenCalledTimes(2);
  });

  it('keeps a 404 as not found without retry', async () => {
    vi.mocked(getFeedById).mockRejectedValueOnce(createStatusError('missing', 404));

    renderFeedPage('/feed/1');

    await expectAnnounced('Feed not found', 'It may have been deleted, or the link is wrong.');
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it('uses the same public Steam address for display, navigation and copying', async () => {
    const address = 'https://store.steampowered.com/wishlist/';
    vi.mocked(getFeedById).mockResolvedValue({ ...NEWS, type: 'steam:wishlist', url: address + '?secret=hidden#token' });
    const writeText = vi.fn().mockRejectedValueOnce(new Error('denied')).mockResolvedValueOnce(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    renderFeedPage('/feed/1');

    expect(await screen.findByText(address)).toBeTruthy();
    expect(document.body.innerHTML).not.toContain('secret');
    const link = screen.getByRole('link', { name: 'Open' });
    expect(link.getAttribute('href')).toBe(address);
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(link.getAttribute('target')).toBe('_blank');
    const copy = screen.getByRole('button', { name: 'Copy' });
    fireEvent.click(copy);
    expect((await screen.findByRole('alert')).textContent).toContain('Could not copy');
    fireEvent.click(copy);
    expect(await screen.findByText('Copied', { selector: '[role="status"]' })).toBeTruthy();
    expect(copy.textContent).toBe('Copied');
    expect(copy.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(1);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(writeText.mock.calls).toEqual([[address], [address]]);
  });

  it.each([
    'javascript:alert(1)',
    'https://user:password@example.org/',
    'https://example.org/?access_token=hidden',
    'broken',
  ])(
    'does not show or offer actions for an unsafe address %s', async (url) => {
      vi.mocked(getFeedById).mockResolvedValue({ ...NEWS, url });
      renderFeedPage('/feed/1');

      expect(await screen.findByText('Address unavailable')).toBeTruthy();
      expect(document.body.innerHTML).not.toContain(url);
      expect(screen.queryByRole('link', { name: 'Open' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Copy' })).toBeNull();
    },
  );

  it('shows the provider and account separately from the full source address', async () => {
    const url = 'https://www.youtube.com/@creator/shorts?lang=en';
    vi.mocked(getFeedById).mockResolvedValue({ ...NEWS, type: 'yt', url });
    renderFeedPage('/feed/1');
    expect(await screen.findByText('YouTube · @creator · ID 1')).toBeTruthy();
    expect(screen.getByText(url)).toBeTruthy();
  });

  it('keeps focus and confirmation available after delete failure', async () => {
    vi.mocked(getFeedById).mockResolvedValue(NEWS);
    vi.mocked(deleteFeedById).mockRejectedValue(new Error('offline'));
    renderFeedPage('/feed/1');

    expect(await screen.findByText('News')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Delete feed' }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }));

    const deleteButton = screen.getByRole('button', { name: 'Delete' });
    deleteButton.focus();
    fireEvent.click(deleteButton);
    expect((await screen.findByRole('alert')).textContent).toBe('Could not delete this feed source. Try again.');
    expect(document.activeElement).toBe(deleteButton);
    expect(screen.getByRole('button', { name: 'Delete' })).toBeTruthy();
  });

  it('requires a new deletion confirmation after navigating to another feed', async () => {
    vi.mocked(getFeedById).mockImplementation(async (id) => ({
      id: id!,
      title: `Feed ${id}`,
      type: 'rss',
      url: `https://example.com/${id}.xml`,
    }));
    vi.mocked(deleteFeedById).mockResolvedValue();
    renderFeedPage('/feed/1');

    expect(await screen.findByText('Feed 1')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Delete feed' }));
    expect(screen.getByRole('button', { name: 'Delete' })).toBeTruthy();

    fireEvent.click(screen.getByRole('link', { name: 'Next feed' }));
    expect(await screen.findByText('Feed 2')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Delete feed' })).toBeTruthy();
    expect(vi.mocked(deleteFeedById)).not.toHaveBeenCalled();
  });
});
