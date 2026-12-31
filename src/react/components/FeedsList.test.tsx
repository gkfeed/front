// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { getAllFeeds } from '../services/feeds';
import { AppProviders } from '../state/AppProviders';
import { createStatusError, getControlValue } from '../testUtils';
import { FeedListPage } from '../pages/FeedListPage';
import { Navbar } from './Navbar';

vi.mock('../services/feeds');

const getFeeds = vi.mocked(getAllFeeds);
const wrapper = ({ children }: { children: ReactNode }) => (
  <MemoryRouter><AppProviders>{children}</AppProviders></MemoryRouter>
);

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe('FeedListPage', () => {
  it('shows loading and loaded feed states', async () => {
    getFeeds.mockResolvedValue([{ id: 1, title: 'News', type: 'rss', url: 'https://example.com/feed.xml' }]);
    render(<><Navbar /><FeedListPage /></>, { wrapper });

    expect(screen.getByLabelText('Loading feeds')).toBeTruthy();
    expect(screen.getByText('Loading feeds.')).toBeTruthy();
    const card = await screen.findByRole('link', { name: 'Open feed News' });
    expect(card.getAttribute('href')).toBe('/feed/1');
    expect(card.textContent).not.toMatch(/Open details|source record/i);
    expect(card.querySelector('svg.feed__chevron[aria-hidden="true"]')).toBeTruthy();
    expect(screen.getByText('Showing 1 feed.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Search feeds'), { target: { value: 'missing' } });
    await waitFor(() => expect(screen.getByText('No matching feeds')).toBeTruthy());
    expect(screen.getByText('No feeds found for search term missing.')).toBeTruthy();
  });

  it('keeps typing local and does not refetch while searching', async () => {
    getFeeds.mockResolvedValue([{ id: 1, title: 'News', type: 'rss', url: 'https://example.com/feed.xml' }]);
    render(<><Navbar /><FeedListPage /></>, { wrapper });

    await screen.findByText('News');

    const searchInput = screen.getByLabelText('Search feeds');
    fireEvent.change(searchInput, { target: { value: 'n' } });
    fireEvent.change(searchInput, { target: { value: 'ne' } });
    fireEvent.change(searchInput, { target: { value: 'new' } });

    expect(getControlValue(searchInput)).toBe('new');
    expect(getFeeds).toHaveBeenCalledTimes(1);
  });

  it('combines platform totals with full URL search, clear and reset', async () => {
    getFeeds.mockResolvedValue([
      { id: 1, title: 'News', type: 'yt', url: 'https://youtube.com/@news/shorts' },
      { id: 2, title: 'Science', type: 'youtube', url: 'https://youtube.com/@science' },
      { id: 3, title: 'Inbox', type: 'inbox', url: '' },
    ]);
    render(<FeedListPage />, { wrapper });

    const all = await screen.findByRole('button', { name: 'All 3' });
    expect(screen.queryByRole('heading', { name: 'My feeds' })).toBeNull();
    expect(screen.queryByText('Total sources: 3')).toBeNull();
    const add = screen.getByRole('link', { name: 'Add feed' });
    expect(add.textContent).toBe('');
    expect(add.title).toBe('Add feed');
    expect(add.getAttribute('href')).toBe('/create');
    const youtube = screen.getByRole('button', { name: 'YouTube 2' });
    fireEvent.click(youtube);
    expect(screen.getByText('Showing 2 feeds.')).toBeTruthy();
    const input = screen.getByRole('searchbox');
    fireEvent.change(input, { target: { value: ' HTTPS://YOUTUBE.COM/@news/shorts ' } });
    await screen.findByText(/1 feed found for search term/);
    expect(screen.queryByText('Science')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Inbox 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(document.activeElement).toBe(input);
    await screen.findByText('Items other users send you');
    expect(screen.queryByText('Science')).toBeNull();
    fireEvent.change(input, { target: { value: 'missing' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Reset filters' }));
    expect(all.getAttribute('aria-pressed')).toBe('true');
    expect(getControlValue(input)).toBe('');
    await screen.findByText('Showing 3 feeds.');
    expect(getFeeds).toHaveBeenCalledTimes(1);
  });

  it('explains authentication failures', async () => {
    getFeeds
      .mockRejectedValueOnce(createStatusError('unauthorized', 401))
      .mockResolvedValueOnce([]);
    render(<FeedListPage />, { wrapper });

    const alert = await screen.findByRole('alert');
    expect(within(alert).getByRole('heading', { name: 'Could not load your feeds' })).toBeTruthy();
    expect(within(alert).getByText('Your session has expired. Please sign in again.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'No feeds yet' })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(screen.getAllByRole('link', { name: 'Add feed' }).map(link => link.getAttribute('href'))).toEqual(['/create', '/create']);
  });
});
