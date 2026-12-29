// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { ApiError } from '../services/apiClient';
import * as auth from '../services/auth';
import { AppProviders } from '../state/AppProviders';
import { LoginPage } from './LoginPage';

vi.mock('../services/auth', () => ({
  restoreSession: vi.fn(),
  loginWithPassword: vi.fn(),
  loginWithPasskey: vi.fn(),
  logoutSession: vi.fn(),
  canUsePasskey: () => true,
}));

beforeEach(() => {
  vi.mocked(auth.restoreSession).mockResolvedValue(null);
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function renderLogin() {
  render(<MemoryRouter><AppProviders><LoginPage /></AppProviders></MemoryRouter>);
}

it.each([
  [401, 'Invalid username or password.'],
  [403, 'Sign-in is not allowed from this address.'],
  [503, 'Sign-in is unavailable. Try again later.'],
])('shows the password sign-in error for %s and clears the password', async (status, message) => {
  vi.mocked(auth.loginWithPassword).mockRejectedValue(new ApiError('Login failed', status));
  renderLogin();
  await screen.findByRole('heading', { name: 'Sign in to GKFEED' });

  fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'alice' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'incorrect' } });
  fireEvent.click(screen.getByRole('button', { name: /^Sign in$/ }));

  expect((await screen.findByRole('alert')).textContent).toBe(message);
  expect((screen.getByLabelText('Password') as HTMLInputElement).value).toBe('');
});

it('links each required field to its error only after an invalid submit', async () => {
  renderLogin();
  const username = await screen.findByLabelText('Username');
  const password = screen.getByLabelText('Password');
  for (const field of [username, password]) {
    expect((field as HTMLInputElement).required).toBe(true);
    expect(field.hasAttribute('aria-describedby')).toBe(false);
  }

  fireEvent.submit(username.closest('form')!);

  for (const [field, message] of [[username, 'Enter your username.'], [password, 'Enter your password.']] as const) {
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(field.getAttribute('aria-describedby')!)?.textContent).toBe(message);
  }
  expect(auth.loginWithPassword).not.toHaveBeenCalled();
});

it('keeps the password form available when the API cannot start passkey sign-in', async () => {
  vi.mocked(auth.loginWithPasskey).mockRejectedValue(new ApiError('Unavailable', 503));
  renderLogin();
  fireEvent.click(await screen.findByRole('button', { name: 'Sign in with a passkey' }));

  expect((await screen.findByRole('alert')).textContent).toBe('Passkey sign-in is unavailable.');
  expect(screen.getByLabelText('Password')).toBeTruthy();
});

it('keeps the account visible after a failed logout and lets the user retry', async () => {
  vi.mocked(auth.restoreSession).mockResolvedValue({ id: 1, name: 'alice' });
  vi.mocked(auth.logoutSession).mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce(undefined);
  renderLogin();
  fireEvent.click(await screen.findByRole('button', { name: /^Log out$/ }));
  const cancel = screen.getByRole('button', { name: 'Cancel' });
  expect(document.activeElement).toBe(cancel);
  fireEvent.click(cancel);
  expect(auth.logoutSession).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Log out$/ }));
  expect(screen.getByRole('status').textContent).toBe('Logged in as alice');

  fireEvent.click(screen.getByRole('button', { name: /^Log out$/ }));
  fireEvent.click(screen.getByRole('button', { name: /^Log out$/ }));
  expect((await screen.findByRole('alert')).textContent).toBe('Unable to log out. Try again.');
  // The effect that moves focus can run after the alert appears.
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Log out$/ })));
  expect(screen.getByText('alice')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: /^Log out$/ }));
  expect(await screen.findByRole('heading', { name: 'Sign in to GKFEED' })).toBeTruthy();
});
