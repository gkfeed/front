// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { McpSettings } from './McpSettings';

const writeText = vi.fn();
const statuses = () => [...document.querySelectorAll('.mcp__actions [role="status"]')].map(el => el.textContent);
const press = (name: string) => act(async () => { fireEvent.click(screen.getByRole('button', { name })); });

beforeEach(async () => {
  vi.useFakeTimers();
  writeText.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { clipboard: { writeText }, language: 'en' });
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => (
    Response.json(init.method === 'POST' ? { secret: 'DEMO_ONLY' } : [])
  )));
  render(<McpSettings heading="MCP" />);
  document.querySelector('details')!.open = true;
  fireEvent.change(screen.getByRole('textbox', { name: 'Key name' }), { target: { value: 'Demo' } });
  await press('Create key');
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('McpSettings copy buttons', () => {
  it.each(['Copy prompt', 'Copy key'])('confirms "%s" inside the button for two seconds', async (name) => {
    await press(name);
    const button = screen.getByRole('button', { name });
    expect(button.querySelector('[aria-hidden="true"]')?.textContent).toBe('Copied');
    expect(statuses().filter(Boolean)).toEqual(['Copied']);

    act(() => { vi.advanceTimersByTime(2_000); });
    expect(button.textContent).toBe(name);
    expect(statuses()).toEqual(['', '']);
  });

  it('keeps an error next to the button', async () => {
    writeText.mockRejectedValueOnce(new Error('denied'));
    await press('Copy prompt');
    act(() => { vi.advanceTimersByTime(5_000); });
    expect(screen.getByRole('button', { name: 'Copy prompt' }).textContent).toBe('Copy prompt');
    const error = screen.getByText(/^Could not copy/);
    expect(error.getAttribute('role')).toBe('status');
    expect(error.className).toBe('field__error');
  });

  it('ignores a result that arrives after a newer copy or after the key is hidden', async () => {
    let finish!: () => void;
    const slow = () => new Promise<void>(resolve => { finish = resolve; });
    writeText.mockImplementationOnce(slow);
    await press('Copy prompt');
    await press('Copy key');
    await act(async () => finish());
    expect(statuses()).toEqual(['', 'Copied']);

    writeText.mockImplementationOnce(slow);
    await press('Copy prompt');
    await press('Hide key');
    await act(async () => finish());
    expect(statuses()).toEqual(['']);
  });
});
