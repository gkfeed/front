// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import {
  AUTOMATIC_FEED_PRIORITIZATION_ENABLED_STORAGE_KEY,
  FEED_PRIORITIZATION_ENABLED_STORAGE_KEY,
  FeedPriorityProvider,
  MANUAL_FEED_PRIORITIZATION_ENABLED_STORAGE_KEY,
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
  it('persists positive whole seconds and restores the last valid threshold on blur', () => {
    stubLocalStorage();
    renderSettings();
    const threshold = () => screen.getByRole<HTMLInputElement>('spinbutton', { name: /viewing threshold/i });
    expect(threshold().value).toBe('20');
    fireEvent.change(threshold(), { target: { value: '37' } });
    cleanup();
    renderSettings();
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
    fireEvent.click(screen.getByRole('radio', { name: 'Preview' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'TikTok' }));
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
    expect(screen.getAllByRole('checkbox')).toHaveLength(14);

    fireEvent.click(screen.getByRole('checkbox', { name: 'Twitch' }));

    expect(JSON.parse(storage.get(DISABLED_PLUGINS_STORAGE_KEY)!)).toEqual(['twitch']);
    expect(screen.getByRole('button', { name: 'Enable all' })).toBeTruthy();
  });

  it('persists manual and automatic feed prioritization separately', () => {
    const storage = stubLocalStorage();
    renderSettings();
    const manual = within(screen.getByRole('radiogroup', { name: 'Manual prioritization' }));
    const automatic = within(screen.getByRole('radiogroup', { name: 'Automatic prioritization' }));

    fireEvent.click(manual.getByRole('radio', { name: 'Disabled' }));
    expect(storage.get(MANUAL_FEED_PRIORITIZATION_ENABLED_STORAGE_KEY)).toBe('false');
    expect(automatic.getByRole('radio', { name: 'Enabled' }).getAttribute('aria-checked')).toBe('true');

    fireEvent.click(automatic.getByRole('radio', { name: 'Disabled' }));
    expect(storage.get(AUTOMATIC_FEED_PRIORITIZATION_ENABLED_STORAGE_KEY)).toBe('false');
  });

  it('persists turning Inbox off and restores it', () => {
    const storage = stubLocalStorage();
    renderSettings();
    const option = (name: string) => within(screen.getByRole('radiogroup', { name: 'Inbox and sending' }))
      .getByRole('radio', { name });
    expect(option('Enabled').getAttribute('aria-checked')).toBe('true');

    fireEvent.click(option('Disabled'));
    expect(storage.get(INBOX_ENABLED_STORAGE_KEY)).toBe('false');
    cleanup();
    renderSettings();
    expect(option('Disabled').getAttribute('aria-checked')).toBe('true');
  });

  it('uses the former shared prioritization preference as a fallback', () => {
    const storage = stubLocalStorage();
    storage.set(FEED_PRIORITIZATION_ENABLED_STORAGE_KEY, 'false');
    renderSettings();

    for (const name of ['Manual prioritization', 'Automatic prioritization']) {
      expect(within(screen.getByRole('radiogroup', { name }))
        .getByRole('radio', { name: 'Disabled' })
        .getAttribute('aria-checked')).toBe('true');
    }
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
