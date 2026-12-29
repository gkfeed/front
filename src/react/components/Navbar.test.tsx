// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Navbar } from './Navbar';

const auth = vi.hoisted(() => ({ user: null as { id: number; name: string } | null }));
vi.mock('../state/useAuth', () => ({ useAuth: () => auth }));

const renderNavbar = (path = '/') => render(
  <MemoryRouter initialEntries={[path]}><Navbar /><button type="button">Outside</button></MemoryRouter>,
);
const trigger = () => screen.getByRole('button', { name: 'Menu' });

beforeEach(() => { auth.user = null; });
afterEach(cleanup);

describe('Navbar', () => {
  it('shows three sections and keeps the other destinations in the menu', () => {
    renderNavbar();
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['/', '/', '/reader', '/live']);

    fireEvent.click(trigger());

    expect(trigger().getAttribute('aria-expanded')).toBe('true');
    for (const [name, href] of [['Create feed', '/create'], ['Feed statistics', '/scores'], ['Settings', '/settings'], ['Login', '/login']]) {
      expect(screen.getByRole('link', { name }).getAttribute('href')).toBe(href);
    }
  });

  it('closes on Escape and returns focus to the trigger', () => {
    renderNavbar();
    fireEvent.click(trigger());
    const link = screen.getByRole('link', { name: 'Settings' });
    link.focus();
    fireEvent.keyDown(link, { key: 'Escape' });

    expect(screen.queryByRole('link', { name: 'Settings' })).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it('closes on an outside press, on focus leaving, and after navigation', () => {
    renderNavbar();
    const outside = screen.getByRole('button', { name: 'Outside' });
    const closers = [
      () => fireEvent.pointerDown(outside),
      () => act(() => { screen.getByRole('link', { name: 'Settings' }).focus(); outside.focus(); }),
      () => fireEvent.click(screen.getByRole('link', { name: 'Settings' })),
    ];
    for (const closeMenu of closers) {
      fireEvent.click(trigger());
      expect(trigger().getAttribute('aria-expanded')).toBe('true');
      closeMenu();
      expect(trigger().getAttribute('aria-expanded')).toBe('false');
    }
  });

  it('shows the account name instead of Login after sign-in', () => {
    auth.user = { id: 1, name: 'reader-one' };
    renderNavbar();
    fireEvent.click(trigger());
    expect(screen.getByRole('link', { name: 'reader-one' }).getAttribute('href')).toBe('/login');
    expect(screen.queryByRole('link', { name: 'Login' })).toBeNull();
  });
});
