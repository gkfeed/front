// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { feedDisplayTitle, feedTypeLabel } from './presentation/feedLabels';
import { LoginPage } from './pages/LoginPage';
import { AppProviders } from './state/AppProviders';
import { i18n, resolveLanguage } from './i18n';

vi.mock('./services/auth', async (importOriginal) => ({
  ...await importOriginal<typeof import('./services/auth')>(),
  restoreSession: async () => null,
}));

afterEach(async () => {
  cleanup();
  await act(async () => {
    await i18n.changeLanguage('en');
  });
});

describe('i18n', () => {
  it('maps Russian locales to Russian and all other locales to English', () => {
    expect(resolveLanguage('ru')).toBe('ru');
    expect(resolveLanguage('ru-RU')).toBe('ru');
    expect(resolveLanguage('ru-KZ')).toBe('ru');
    expect(resolveLanguage('en-US')).toBe('en');
    expect(resolveLanguage('de-DE')).toBe('en');
    expect(resolveLanguage('russian')).toBe('en');
    expect(resolveLanguage(undefined)).toBe('en');
  });

  it('localizes catalog labels and only the system Inbox title', async () => {
    await i18n.changeLanguage('ru');
    const t = i18n.getFixedT('ru');
    expect(feedDisplayTitle({ type: 'inbox', title: 'Inbox' }, t)).toBe('Входящие');
    expect(feedDisplayTitle({ type: 'web', title: 'Inbox' }, t)).toBe('Inbox');
    expect(feedDisplayTitle({ type: 'inbox', title: 'Личное' }, t)).toBe('Личное');
    expect(feedTypeLabel('Spotify playlist', t)).toBe('Плейлист Spotify');
    expect(feedTypeLabel('Spotify', t)).toBe('Spotify');
    expect(feedTypeLabel('Spotify playlist', i18n.getFixedT('en'))).toBe('Spotify playlist');
    expect([1, 2, 5, 11, 21].map(n => t('mcp.days', { n, count: n })))
      .toEqual(['1 день', '2 дня', '5 дней', '11 дней', '21 день']);
    expect(t('feed.showing', { count: 22 })).toBe('Показаны 22 ленты.');
    expect(t('feed.found', { count: 3, query: 'VK' })).toBe('По запросу «VK» найдены 3 ленты.');
  });

  it('renders the login UI in both supported languages', async () => {
    const renderLogin = () => render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <AppProviders>
            <LoginPage />
          </AppProviders>
        </MemoryRouter>
      </I18nextProvider>,
    );

    await act(async () => {
      await i18n.changeLanguage('ru');
    });
    renderLogin();
    expect(await screen.findByRole('heading', { name: 'Вход в GKFEED' })).toBeTruthy();
    expect(screen.getByLabelText('Имя пользователя')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Войти' })).toBeTruthy();

    cleanup();
    await act(async () => {
      await i18n.changeLanguage('en');
    });
    renderLogin();
    expect(await screen.findByRole('heading', { name: 'Sign in to GKFEED' })).toBeTruthy();
    expect(screen.getByLabelText('Username')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
  });
});
