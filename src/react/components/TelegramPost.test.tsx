// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { TelegramPost } from './TelegramPost';
import { isTelegramPost } from '../domain/feedItemUrls';

afterEach(cleanup);
it('recognizes Telegram posts and excludes channel roots and lookalike hosts', () => {
  expect(isTelegramPost('https://t.me/mudotalida')).toBe(false);
  expect(isTelegramPost('https://t.me/mudotalida/9136')).toBe(true);
  expect(isTelegramPost('https://t.me.evil.test/mudotalida/9136')).toBe(false);
});
it('renders formatted text, links and all photos while rejecting unsafe markup', () => {
  const { container } = render(<TelegramPost sourceTitle="Мой канал" item={{ id: 1, feedId: 2, title: 'Post', link: 'https://t.me/mudotalida/9136', text: '<b>Hello</b> <a href="https://example.org/">link</a><img src="https://example.org/1.jpg" onerror="alert(1)"><img src="https://example.org/2.jpg"><a href="https://t.me/mudotalida/9136">Video</a><a href="javascript:alert(1)">bad</a><script>alert(1)</script>' }} />);
  expect(container.querySelector('b')?.textContent).toBe('Hello');
  expect(screen.queryByRole('heading')).toBeNull();
  expect(screen.getByRole('link', { name: 'Мой канал' }).getAttribute('href')).toBe('https://t.me/mudotalida');
  expect(screen.queryByRole('link', { name: 'Telegram' })).toBeNull();
  expect(screen.getByRole('link', { name: 'link' }).getAttribute('href')).toBe('https://example.org/');
  expect(screen.getByRole('link', { name: 'Video' }).getAttribute('href')).toBe('https://t.me/mudotalida/9136');
  expect(container.querySelector('img')?.getAttribute('src')).toBe('https://example.org/1.jpg');
  fireEvent.click(screen.getByRole('button', { name: /next slide/i }));
  expect(container.querySelector('img')?.getAttribute('src')).toBe('https://example.org/2.jpg');
  expect(screen.getByText('2 / 2')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /previous slide/i }));
  expect(container.querySelector('img')?.getAttribute('src')).toBe('https://example.org/1.jpg');
  expect(container.querySelector('[onerror], script, a[href^="javascript:"]')).toBeNull();
});
it('shows a post link when text and media are absent', () => {
  render(<TelegramPost item={{ id: 1, feedId: 2, title: '', link: 'https://t.me/mudotalida/9136', text: '' }} />);
  const link = screen.getByRole('link', { name: 'Telegram' });
  expect(link.getAttribute('href')).toBe('https://t.me/mudotalida/9136');
  expect(link.querySelector('svg')).toBeTruthy();
  expect(screen.getByRole('link', { name: '@mudotalida' }).getAttribute('href')).toBe('https://t.me/mudotalida');
});
