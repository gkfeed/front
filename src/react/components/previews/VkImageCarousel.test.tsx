// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { VkImageCarousel } from './VkImageCarousel';

afterEach(cleanup);

function gallery(fallbackSrc?: string) {
  const onPreviewError = vi.fn();
  const preview = { src: 'a', imageUrls: ['a', 'b', 'c'], alt: 'Photo', fallbackSrc };
  render(<VkImageCarousel href="/post" preview={preview} onPreviewError={onPreviewError} />);
  return {
    image: screen.getByRole('img'),
    next: screen.getByRole('button', { name: 'Next slide' }),
    previous: screen.getByRole('button', { name: 'Previous slide' }),
    onPreviewError,
  };
}

it('skips a broken middle photo in both directions with buttons and keys', () => {
  const { image, next, previous, onPreviewError } = gallery();
  fireEvent.click(next);
  expect(image.getAttribute('src')).toBe('b');
  fireEvent.error(image);
  expect(image.getAttribute('src')).toBe('c');
  fireEvent.click(previous);
  expect(image.getAttribute('src')).toBe('a');
  next.focus();
  fireEvent.keyDown(window, { key: 'ArrowRight' });
  expect(image.getAttribute('src')).toBe('c');
  fireEvent.keyDown(window, { key: 'ArrowLeft' });
  expect(image.getAttribute('src')).toBe('a');
  expect(onPreviewError).not.toHaveBeenCalled();
});

it('continues backwards across consecutive failures and stops when all images fail', () => {
  const { image, previous, onPreviewError } = gallery();
  previous.focus();
  fireEvent.keyDown(window, { key: 'ArrowLeft' });
  expect(image.getAttribute('src')).toBe('c');
  fireEvent.error(image);
  expect(image.getAttribute('src')).toBe('b');
  fireEvent.error(image);
  expect(image.getAttribute('src')).toBe('a');
  expect(onPreviewError).not.toHaveBeenCalled();
  fireEvent.error(image);
  expect(onPreviewError).toHaveBeenCalledOnce();
});

it('skips the first slide only after both the original and fallback fail', () => {
  const { image, onPreviewError } = gallery('thumbnail');
  fireEvent.error(document.querySelector('[data-preview-preloader]')!);
  expect(image.getAttribute('src')).toBe('thumbnail');
  fireEvent.error(image);
  expect(image.getAttribute('src')).toBe('b');
  expect(onPreviewError).not.toHaveBeenCalled();
});
