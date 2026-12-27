// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it } from 'vitest';

import { AppProviders } from '../state/AppProviders';
import { FeedCard } from './FeedCard';

afterEach(cleanup);

it.each([
  ['yt', 'https://youtube.com/@creator/shorts', '@creator/shorts', 'https://youtube.com/@creator/shorts'],
  ['steam:wishlist', 'https://store.steampowered.com/wishlist/?secret=123', 'store.steampowered.com/wishlist/', 'https://store.steampowered.com/wishlist/'],
  ['inbox', '', 'Items other users send you', 'Items other users send you'],
])('renders the list label and details address for %s', (type, url, label, address) => {
  const feed = { id: 21, type, title: 'Source', url };
  render(
    <MemoryRouter>
      <AppProviders>
        <FeedCard feed={feed} />
        <FeedCard feed={feed} asLink={false} />
      </AppProviders>
    </MemoryRouter>,
  );

  const link = screen.getByRole('link');
  expect(link.textContent).not.toContain('#21');
  const details = screen.getByRole('article');
  expect(details.textContent).toBe(`Source#21${address}`);
  expect(details.querySelector('a, .feed__chevron')).toBeNull();
  expect(link.getAttribute('href')).toBe('/feed/21');
  expect(link.querySelector('.feed__url')?.textContent).toBe(label);
  expect(details.querySelector('.feed__url')?.textContent).toBe(address);
});
