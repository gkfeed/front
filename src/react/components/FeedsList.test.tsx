// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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
    await waitFor(() => expect(screen.getByText('No matching feeds.')).toBeTruthy());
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

  it('explains authentication failures', async () => {
    getFeeds
      .mockRejectedValueOnce(createStatusError('unauthorized', 401))
      .mockResolvedValueOnce([]);
    render(<FeedListPage />, { wrapper });

    expect(await screen.findByText('Your session has expired. Please sign in again.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(/No feeds yet/)).toBeTruthy();
  });
});
