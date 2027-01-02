// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import {
  AUTOMATIC_FEED_PRIORITIZATION_ENABLED_STORAGE_KEY,
  FEED_PRIORITIZATION_ENABLED_STORAGE_KEY,
  FeedPriorityProvider,
} from '../state/FeedPriorityProvider';
import { INBOX_ENABLED_STORAGE_KEY, InboxPreferencesProvider } from '../state/InboxPreferencesProvider';
import { NsfwPreferencesProvider } from '../state/NsfwPreferencesProvider';
import {
  DISABLED_PLUGINS_STORAGE_KEY,
  PluginPreferencesProvider,
} from '../state/PluginPreferencesProvider';
import { ReaderItemOrderPreferencesProvider } from '../state/ReaderItemOrderPreferencesProvider';
import { PluginSettingsProvider } from '../state/PluginSettingsProvider';
import { restoreLocalStorage, stubLocalStorage } from '../testUtils';
import { SettingsPage } from './SettingsPage';

const TIKTOK_PLUGIN_SETTINGS_STORAGE_KEY = 'gkfeed.pluginSettings.tiktok.v1';

afterEach(() => {
  cleanup();
  restoreLocalStorage();
});

describe('SettingsPage', () => {
  it('marks autosave with a decorative icon', () => {
    stubLocalStorage();
    renderSettings();
    const label = screen.getByText('Autosave');
    expect(label.textContent).toBe('Autosave');
    expect(label.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('persists positive whole seconds and restores the last valid threshold on blur', () => {
    stubLocalStorage();
    renderSettings();
    const threshold = () => screen.getByRole<HTMLInputElement>('spinbutton', { name: /viewing threshold/i });
    expect(threshold().value).toBe('20');
    fireEvent.change(threshold(), { target: { value: '37' } });
    cleanup();
    renderSettings();
    expect(threshold().value).toBe('37');
    fireEvent.click(screen.getByRole('button', { name: 'Increase threshold' }));
    expect(threshold().value).toBe('38');
    fireEvent.click(screen.getByRole('button', { name: 'Decrease threshold' }));
    expect(threshold().value).toBe('37');
    for (const value of ['', '0', '-1', '1.5']) {
      fireEvent.change(threshold(), { target: { value } });
      fireEvent.blur(threshold());
      expect(threshold().value).toBe('37');
    }
  });

  it('disables nested controls without losing values and restores them on re-enable', () => {
    const storage = stubLocalStorage();
    renderSettings();
    fireEvent.click(screen.getByText('Plugins'));
    fireEvent.click(screen.getByRole('radio', { name: 'Preview' }));
    fireEvent.click(screen.getByRole('switch', { name: 'TikTok' }));
    expect((screen.getByRole('radio', { name: 'Preview' }) as HTMLButtonElement).matches(':disabled')).toBe(true);
    expect(JSON.parse(storage.get(TIKTOK_PLUGIN_SETTINGS_STORAGE_KEY)!).playbackMode).toBe('preview');
    fireEvent.click(screen.getByRole('button', { name: 'Enable all' }));
    expect((screen.getByRole('radio', { name: 'Preview' }) as HTMLButtonElement).matches(':disabled')).toBe(false);
    expect(screen.getByRole('radio', { name: 'Preview' }).getAttribute('aria-checked')).toBe('true');
  });
  it('renders every built-in plugin and persists a disabled integration', () => {
    const storage = stubLocalStorage();
    renderSettings();

    expect(screen.getByRole('heading', { name: 'Settings', level: 1 })).toBeTruthy();
    fireEvent.click(screen.getByText('Plugins'));
    expect(within(screen.getByText('Plugins').closest('details')!).getAllByRole('switch')).toHaveLength(15);

    fireEvent.click(screen.getByRole('switch', { name: 'Twitch' }));

    expect(JSON.parse(storage.get(DISABLED_PLUGINS_STORAGE_KEY)!)).toEqual(['twitch']);
    expect(screen.getByRole('button', { name: 'Enable all' })).toBeTruthy();
  });

  it('persists automatic prioritization and offers no manual one', () => {
    const storage = stubLocalStorage();
    renderSettings();
    const automatic = screen.getByRole<HTMLInputElement>('switch', { name: 'Automatic prioritization' });
    expect(screen.queryByRole('switch', { name: 'Manual prioritization' })).toBeNull();
    expect(automatic.checked).toBe(true);

    fireEvent.click(automatic);
    expect(storage.get(AUTOMATIC_FEED_PRIORITIZATION_ENABLED_STORAGE_KEY)).toBe('false');
  });

  it('persists turning Inbox off and restores it', () => {
    const storage = stubLocalStorage();
    renderSettings();
    const inbox = () => screen.getByRole<HTMLInputElement>('switch', { name: 'Inbox and sending' });
    expect(inbox().checked).toBe(true);
    fireEvent.click(inbox());
    expect(storage.get(INBOX_ENABLED_STORAGE_KEY)).toBe('false');
    cleanup();
    renderSettings();
    expect(inbox().checked).toBe(false);
  });

  it('uses the former shared prioritization preference as a fallback', () => {
    const storage = stubLocalStorage();
    storage.set(FEED_PRIORITIZATION_ENABLED_STORAGE_KEY, 'false');
    renderSettings();

    expect(screen.getByRole<HTMLInputElement>('switch', { name: 'Automatic prioritization' }).checked).toBe(false);
  });
});

function renderSettings() {
  return render(
    <FeedPriorityProvider>
      <NsfwPreferencesProvider>
        <PluginPreferencesProvider>
          <PluginSettingsProvider>
            <ReaderItemOrderPreferencesProvider>
              <InboxPreferencesProvider><SettingsPage /></InboxPreferencesProvider>
            </ReaderItemOrderPreferencesProvider>
          </PluginSettingsProvider>
        </PluginPreferencesProvider>
      </NsfwPreferencesProvider>
    </FeedPriorityProvider>,
  );
}
