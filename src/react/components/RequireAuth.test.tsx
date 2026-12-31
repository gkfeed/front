// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { restoreSession } from '../services/auth';
import { AppProviders } from '../state/AppProviders';
import { getRouteLocation } from '../state/routes';
import { RequireAuth } from './RequireAuth';
import { LoginPage } from '../pages/LoginPage';

vi.mock('../services/auth', async (importOriginal) => ({
  ...await importOriginal<typeof import('../services/auth')>(),
  restoreSession: vi.fn(),
}));

const restoreLogin = vi.mocked(restoreSession);

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
  vi.restoreAllMocks();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe('RequireAuth', () => {
  it('redirects anonymous users to login without mounting protected content', async () => {
    restoreLogin.mockResolvedValue(null);
    renderProtectedRoute('/create?draft=1');

    expect(screen.queryByText('Protected content')).toBeNull();
    expect(await screen.findByText('Login at /create?draft=1')).toBeTruthy();
  });

  it('renders protected content only after the API confirms the session', async () => {
    restoreLogin.mockResolvedValue({ id: 1, name: 'alice' });

    renderProtectedRoute('/create');

    expect(screen.queryByText('Protected content')).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('Checking authentication');
    expect(await screen.findByText('Protected content')).toBeTruthy();
  });

  it('redirects when the API reports no session', async () => {
    restoreLogin.mockResolvedValue(null);

    renderProtectedRoute('/create');

    expect(await screen.findByText('Login at /create')).toBeTruthy();
    expect(screen.queryByText('Protected content')).toBeNull();
  });

  it('returns to the protected route after retrying a session check', async () => {
    restoreLogin.mockRejectedValueOnce(new Error('Network unavailable')).mockResolvedValueOnce({ id: 1, name: 'alice' });

    renderProtectedRoute('/create?draft=1', <LoginPage />);

    expect((await screen.findByRole('alert')).textContent).toBe('Could not check your sessionCheck your connection and try again.');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Protected content')).toBeTruthy();
    expect(restoreLogin).toHaveBeenCalledTimes(2);
  });
});

function renderProtectedRoute(path: string, login = <LoginLocation />) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppProviders>
        <Routes>
          <Route path="/create" element={<RequireAuth><ProtectedContent /></RequireAuth>} />
          <Route path="/login" element={login} />
        </Routes>
      </AppProviders>
    </MemoryRouter>,
  );
}

function ProtectedContent() {
  return <div>Protected content</div>;
}

function LoginLocation() {
  const location = useLocation();
  const from = getRouteLocation(location.state);

  return <div>Login at {from?.pathname}{from?.search}</div>;
}
