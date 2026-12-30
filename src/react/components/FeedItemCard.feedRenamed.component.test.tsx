// @vitest-environment jsdom

import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { ApiError } from '../services/apiClient';
import { getPreview, item as baseItem } from './FeedItemCard.component.testUtils';
import { FeedItemCard } from './FeedItemCard';
import { FeedRenameContext, type RenameFeed } from './feedRenameContext';
import { ShareItemButton } from './ShareItemButton';

const item = {
  ...baseItem,
  link: 'https://www.instagram.com/new_name#feed-renamed',
  title: '🔁 old_name is now another_title',
  text: 'This Instagram profile was renamed.',
};
const setup = (renameFeed: RenameFeed, overrides = {}) => render(
  <FeedRenameContext value={renameFeed}>
    <FeedItemCard item={{ ...item, ...overrides }} sourceType="inst" />
  </FeedRenameContext>,
);
const button = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Change name to new_name' });

it('shows the rename as a service message with the name taken from the link', () => {
  const { container } = setup(vi.fn());
  expect(screen.getByRole('heading', { name: item.title })).toBeTruthy();
  expect(screen.getByText(item.text)).toBeTruthy();
  expect(screen.getByText('instagram.com · Instagram')).toBeTruthy();
  expect(button().disabled).toBe(false);
  expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['https://www.instagram.com/new_name']);
  expect(container.querySelector('.reader-card')?.className).toBe('reader-card reader-card--feed-error');
  expect(getPreview).not.toHaveBeenCalled();
});

it('sends one request while the change is being saved', () => {
  const renameFeed = vi.fn(() => new Promise<void>(() => {}));
  setup(renameFeed);
  fireEvent.click(button());
  const saving = screen.getByRole<HTMLButtonElement>('button', { name: 'Changing name…' });
  expect(saving.disabled).toBe(true);
  fireEvent.click(saving);
  expect(renameFeed).toHaveBeenCalledExactlyOnceWith(item, 'https://www.instagram.com/new_name');
});

it.each([
  [new ApiError('', 409), 'You already have a subscription to new_name. The old one was not changed.'],
  [new ApiError('', 404), 'The subscription was not found. It may have been deleted.'],
  [new ApiError('', 405), 'The server cannot change subscriptions yet. Try again later.'],
  [new ApiError('', 401), 'Your session has expired. Please sign in again.'],
  [new TypeError('Network error'), 'Could not change the name. Check your connection and try again.'],
])('explains the failure and allows another attempt: %s', async (error, message) => {
  setup(vi.fn().mockRejectedValue(error));
  fireEvent.click(button());
  expect((await screen.findByRole('alert')).textContent).toBe(message);
  expect(button().disabled).toBe(false);
});

it.each([
  'https://evil.example/new_name#feed-renamed',
  'https://soundcloud.com/new_name#feed-renamed',
])('offers neither a change nor a link for %s', (link) => {
  setup(vi.fn(), { link });
  expect(screen.queryByRole('button')).toBeNull();
  expect(screen.queryByRole('link')).toBeNull();
  expect(screen.getByText(/new profile link is invalid/)).toBeTruthy();
});

it('does not offer to send the message', () => {
  render(<ShareItemButton item={item} />);
  expect(screen.queryByRole('button')).toBeNull();
});
