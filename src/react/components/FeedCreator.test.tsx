// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createFeed, getAllFeeds } from '../services/feeds';
import { getOpenGraphPreview } from '../services/openGraph';
import { AppProviders } from '../state/AppProviders';
import { getControlValue } from '../testUtils';
import { CreateFeedPage } from '../pages/CreateFeedPage';

vi.mock('../services/feeds');
vi.mock('../services/openGraph');

const create = vi.mocked(createFeed);
const getPreview = vi.mocked(getOpenGraphPreview);

function renderByUrl() {
  vi.mocked(getAllFeeds).mockResolvedValue([]);
  render(<AppProviders><CreateFeedPage /></AppProviders>);
  fireEvent.click(screen.getByRole('radio', { name: 'By URL' }));
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe('CreateFeedPage', () => {
  it('requires only a URL by default', async () => {
    renderByUrl();

    fireEvent.click(screen.getByText('Additional settings'));
    expect(screen.getByRole('button', { name: 'Type Automatic' })).toBeTruthy();
    expect(screen.getByLabelText('Title (optional)').hasAttribute('required')).toBe(false);
    expect(screen.queryByRole('radiogroup', { name: 'Type' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Add feed' }));
    expect(screen.getByLabelText('Link').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getAllByRole('alert')).toHaveLength(1);

    fireEvent.change(screen.getByLabelText('Link'), { target: { value: 'javascript:alert(1)' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add feed' }));
    expect(screen.getByLabelText('Link').getAttribute('aria-invalid')).toBe('true');
    expect(create).not.toHaveBeenCalled();

    create.mockRejectedValueOnce(new Error('offline'));
    fireEvent.change(screen.getByLabelText('Link'), { target: { value: 'https://www.youtube.com/@gkfeed' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add feed' }));
    expect(await screen.findByText('Could not save feed source. Try again.')).toBeTruthy();
    expect(getControlValue(screen.getByLabelText('Link'))).toBe('https://www.youtube.com/@gkfeed');

    create.mockResolvedValueOnce([]);
    fireEvent.change(screen.getByLabelText('Link'), { target: { value: '  https://www.youtube.com/@gkfeed  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add feed' }));
    expect(await screen.findByText('Feed source saved.')).toBeTruthy();
    expect(create).toHaveBeenLastCalledWith({ url: 'https://www.youtube.com/@gkfeed' }, null);
    expect(getPreview).not.toHaveBeenCalled();
    expect(getControlValue(screen.getByLabelText('Link'))).toBe('');
  });

  it('passes YouTube tabs to the API without a metadata request', async () => {
    renderByUrl();
    create.mockResolvedValueOnce([]);
    const url = 'https://youtube.com/@gkfeed/shorts?si=shared';
    fireEvent.change(screen.getByLabelText('Link'), { target: { value: url } });
    fireEvent.click(screen.getByRole('button', { name: 'Add feed' }));

    expect(await screen.findByText('Feed source saved.')).toBeTruthy();
    expect(create).toHaveBeenCalledExactlyOnceWith({ url }, null);
    expect(getPreview).not.toHaveBeenCalled();
  });

  it('returns focus from the type picker and keeps the draft when settings collapse', () => {
    renderByUrl();
    const settings = screen.getByText('Additional settings');
    fireEvent.click(settings);
    const trigger = screen.getByRole('button', { name: 'Type Automatic' });
    fireEvent.click(trigger);
    const automatic = screen.getByRole('radio', { name: 'Automatic' });
    automatic.focus();
    fireEvent.keyDown(automatic, { key: 'Escape' });
    expect(document.activeElement).toBe(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    fireEvent.change(screen.getByLabelText('Title (optional)'), { target: { value: 'News' } });
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('radio', { name: 'YouTube' }));
    expect(document.activeElement).toBe(trigger);
    fireEvent.click(settings);
    fireEvent.click(settings);
    expect(getControlValue(screen.getByLabelText('Title (optional)'))).toBe('News');
    expect(screen.getByRole('button', { name: 'Type YouTube' })).toBe(trigger);
  });

  it('saves the title and type selected in the form', async () => {
    renderByUrl();

    fireEvent.click(screen.getByText('Additional settings'));
    expect(screen.getByRole('button', { name: 'Type Automatic' }).getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Type Automatic' }));
    expect(screen.getByRole('radiogroup', { name: 'Type' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'YouTube' }).getAttribute('value')).toBe('yt');
    for (const name of ['Author.Today', 'Telegram', 'Epic Games Store free games', 'Liveball', 'SoundCloud', 'Steam Wishlist']) {
      expect(screen.queryByRole('radio', { name })).toBeNull();
    }
    expect((screen.getByRole('radio', { name: 'Automatic' }) as HTMLInputElement).checked).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Add feed' }));
    expect(screen.getByLabelText('Title (optional)').getAttribute('aria-invalid')).toBeNull();
    expect(screen.getByLabelText('Link').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getAllByRole('alert')).toHaveLength(1);

    const input = { title: 'News', type: 'yt', url: 'https://example.com/feed.xml' };
    create.mockResolvedValueOnce([]);
    fireEvent.change(screen.getByLabelText('Title (optional)'), { target: { value: '  News  ' } });
    fireEvent.click(screen.getByRole('radio', { name: 'YouTube' }));
    expect(screen.queryByRole('radiogroup', { name: 'Type' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Type YouTube' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Link'), { target: { value: '  https://example.com/feed.xml  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add feed' }));
    expect(await screen.findByText('Feed source saved.')).toBeTruthy();
    expect(create).toHaveBeenLastCalledWith(input, null);
    expect(getPreview).not.toHaveBeenCalled();
    expect(getControlValue(screen.getByLabelText('Title (optional)'))).toBe('');
  });

  it.each([
    ['denied', { readText: () => Promise.reject(new DOMException('Denied', 'NotAllowedError')) }],
    ['unavailable', undefined],
  ])('keeps the draft and manual entry when clipboard access is %s', async (_state, clipboard) => {
    vi.stubGlobal('navigator', { clipboard, language: 'en' });
    renderByUrl();
    const link = screen.getByLabelText('Link');
    fireEvent.change(link, { target: { value: 'draft' } });
    fireEvent.click(screen.getByRole('button', { name: 'Paste from clipboard' }));
    const hint = 'Could not read the clipboard. Paste the link manually.';
    expect(await screen.findByText(hint)).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(link));
    expect(getControlValue(link)).toBe('draft');

    fireEvent.change(link, { target: { value: 'https://example.com/feed.xml' } });
    expect(screen.queryByText(hint)).toBeNull();
    expect(getControlValue(link)).toBe('https://example.com/feed.xml');
  });

  it('requires an author URL when Boosty is selected', () => {
    renderByUrl();
    fireEvent.click(screen.getByText('Additional settings'));
    fireEvent.click(screen.getByRole('button', { name: 'Type Automatic' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Boosty' }));
    fireEvent.change(screen.getByLabelText('Link'), { target: { value: 'https://boosty.to/2hidden/posts/447585f3-52b5-48ac-9f19-e3ed386375a3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add feed' }));

    expect(screen.getByRole('alert').textContent).toBe('Enter a Boosty author page URL, such as https://boosty.to/2hidden.');
    expect(create).not.toHaveBeenCalled();
  });

  it.each([
    ['Instagram', { type: 'inst' }],
    ['Instagram stories', { type: 'stories' }],
    ['Instagram posts and stories', { types: ['inst', 'stories'] }],
    ['Automatic', {}],
  ])('saves the selected type without requiring a title: %s', async (label, selection) => {
    renderByUrl();
    create.mockResolvedValueOnce([]);
    fireEvent.click(screen.getByText('Additional settings'));
    fireEvent.click(screen.getByRole('button', { name: 'Type Automatic' }));
    fireEvent.click(screen.getByRole('radio', { name: label }));
    fireEvent.change(screen.getByLabelText('Link'), { target: { value: 'https://instagram.com/Example/' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add feed' }));

    expect(await screen.findByText('Feed source saved.')).toBeTruthy();
    expect(create).toHaveBeenCalledExactlyOnceWith({ url: 'https://instagram.com/Example/', ...selection }, null);
    expect(getPreview).not.toHaveBeenCalled();
  });
});
