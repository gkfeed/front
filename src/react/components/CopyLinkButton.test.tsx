// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CopyLinkButton } from './CopyLinkButton';

const url = 'https://www.tiktok.com/@creator/video/123';
const CHECK = 'path[d="M5 12l4 4L19 6"]';
const writeText = vi.fn();

const button = () => screen.getByRole('button', { name: 'Copy link' });
const isCopied = () => button().querySelector(CHECK) !== null;
const click = () => act(async () => { fireEvent.click(button()); });
const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

beforeEach(() => {
  vi.useFakeTimers();
  writeText.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { clipboard: { writeText }, language: 'en' });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('CopyLinkButton', () => {
  it.each([true, false])('confirms success for two seconds (compact: %s)', async (compact) => {
    render(<CopyLinkButton url={url} className="copy" compact={compact} />);
    const usual = button().innerHTML;
    button().focus();
    await click();

    expect(writeText).toHaveBeenCalledWith(url);
    expect(isCopied()).toBe(true);
    expect(button().querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(button().textContent).toBe(compact ? '' : 'Copy linkCopied');
    expect(screen.getByRole('status').textContent).toBe('Copied');
    expect(document.activeElement).toBe(button());

    advance(1_999);
    expect(isCopied()).toBe(true);
    advance(1);
    expect(button().innerHTML).toBe(usual);
    expect(screen.getByRole('status').textContent).toBe('');
    expect(document.activeElement).toBe(button());
  });

  it('restarts the two seconds when pressed again', async () => {
    render(<CopyLinkButton url={url} className="copy" compact />);
    await click();
    advance(1_500);
    await click();
    advance(1_500);
    expect(isCopied()).toBe(true);
    advance(500);
    expect(isCopied()).toBe(false);
  });

  it('shows no confirmation after a failure, including a failed repeat', async () => {
    writeText.mockRejectedValueOnce(new Error('denied'));
    render(<CopyLinkButton url={url} className="copy" compact />);
    await click();
    expect(isCopied()).toBe(false);
    await click();
    expect(isCopied()).toBe(true);
    writeText.mockRejectedValueOnce(new Error('denied'));
    await click();
    expect(isCopied()).toBe(false);
  });

  it('does not confirm a different link and clears the timer on unmount', async () => {
    const view = render(<CopyLinkButton url={url} className="copy" compact />);
    await click();
    view.rerender(<CopyLinkButton url={`${url}4`} className="copy" compact />);
    expect(isCopied()).toBe(false);
    expect(button().title).toBe('');
    view.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
