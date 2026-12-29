// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { shareItem } from '../services/shares';
import { AuthContext, type AuthContextValue } from '../state/authContext';
import { FeatureUseCasesProvider } from '../state/FeatureUseCasesProvider';
import { createStatusError } from '../testUtils';
import { ShareItemButton } from './ShareItemButton';

vi.mock('../services/shares');

const share = vi.mocked(shareItem);
const USER = { id: 1, name: 'reader' };
const ITEM = { id: 5, feedId: 2, link: 'https://example.com/story', title: 'Story', text: '' };

function openDialog() {
  render(
    <AuthContext value={{ user: USER, status: 'authenticated' } as unknown as AuthContextValue}>
      <FeatureUseCasesProvider><ShareItemButton item={ITEM} /></FeatureUseCasesProvider>
    </AuthContext>,
  );
  const trigger = screen.getByRole('button', { name: 'Send item to a user' });
  trigger.focus();
  fireEvent.click(trigger);
  return trigger;
}

const recipient = () => screen.getByLabelText('Recipient user ID');
const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });
const send = () => fireEvent.click(screen.getByRole('button', { name: 'Send' }));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe('ShareItemButton', () => {
  it('sends an item with a note and returns focus when done', async () => {
    share.mockResolvedValueOnce(undefined);
    const trigger = openDialog();
    expect(document.activeElement).toBe(recipient());

    type(recipient(), '#42');
    type(screen.getByLabelText('Note (optional)'), ' Read this ');
    send();

    expect((await screen.findByRole('status')).textContent).toContain('Sent to user #42.');
    expect(share).toHaveBeenCalledExactlyOnceWith(
      { itemId: 5, recipientUserId: 42, note: 'Read this' }, expect.any(String), USER,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('rejects an invalid recipient, the sender and a long note without a request', () => {
    openDialog();
    send();
    expect(screen.getByRole('alert').textContent).toBe('Enter a numeric user ID.');
    type(recipient(), '1');
    expect(screen.getByRole('alert').textContent).toContain('This is your own ID.');
    type(recipient(), '42');
    type(screen.getByLabelText('Note (optional)'), 'x'.repeat(501));
    send();
    expect(screen.getByLabelText('Note (optional)').getAttribute('aria-invalid')).toBe('true');
    expect(share).not.toHaveBeenCalled();
  });

  it('shows the note counter only when fewer than 100 characters remain', () => {
    openDialog();
    const note = screen.getByLabelText('Note (optional)');
    const description = () => document.getElementById(note.getAttribute('aria-describedby')!)?.textContent;
    const counter = () => screen.queryByText(/of 500 characters/)?.textContent;

    expect(counter()).toBeUndefined();
    type(note, 'x'.repeat(400));
    expect(counter()).toBeUndefined();
    expect(description()).toBe('Up to 500 characters.');

    type(note, 'x'.repeat(401));
    expect(counter()).toBe('401 of 500 characters');
    type(note, 'x'.repeat(500));
    expect(counter()).toBe('500 of 500 characters');
    expect(note.getAttribute('aria-invalid')).toBeNull();
    type(note, 'x'.repeat(501));
    expect(counter()).toBe('501 of 500 characters');
    expect(description()).toBe('Up to 500 characters.');

    type(note, 'x'.repeat(400));
    expect(counter()).toBeUndefined();
  });

  it('reuses the idempotency key for a retry and replaces it for an edited share', async () => {
    share.mockRejectedValue(new Error('offline'));
    openDialog();
    type(recipient(), '42');
    send();
    await screen.findByText('Could not send the item. Try again.');
    send();
    await waitFor(() => expect(share).toHaveBeenCalledTimes(2));
    await screen.findByText('Could not send the item. Try again.');
    type(recipient(), '43');
    send();
    await waitFor(() => expect(share).toHaveBeenCalledTimes(3));

    const [first, retry, edited] = share.mock.calls.map(([, key]) => key);
    expect(retry).toBe(first);
    expect(edited).not.toBe(first);
    await screen.findByText('Could not send the item. Try again.');
  });

  it('explains a recipient without an Inbox', async () => {
    share.mockRejectedValueOnce(createStatusError('missing', 404));
    openDialog();
    type(recipient(), '42');
    send();
    expect(await screen.findByText(/User #42 has no Inbox/)).toBeTruthy();
  });

  it('closes on Escape, but not while sending', async () => {
    let finish!: () => void;
    share.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    openDialog();
    type(recipient(), '42');
    send();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.getByRole('button', { name: 'Sending…' })).toBeTruthy();
    finish();
    await screen.findByRole('status');
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
