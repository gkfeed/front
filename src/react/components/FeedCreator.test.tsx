// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createFeed, createLegacyFeed, getAllFeeds } from '../services/feeds';
import { getOpenGraphPreview } from '../services/openGraph';
import { AppProviders } from '../state/AppProviders';
import { getControlValue } from '../testUtils';
import { CreateFeedPage } from '../pages/CreateFeedPage';

vi.mock('../services/feeds');
vi.mock('../services/openGraph');

const create = vi.mocked(createFeed);
const legacyCreate = vi.mocked(createLegacyFeed);
const getPreview = vi.mocked(getOpenGraphPreview);

function renderByUrl() {
  vi.mocked(getAllFeeds).mockResolvedValue([]);
  render(<AppProviders><CreateFeedPage /></AppProviders>);
  fireEvent.click(screen.getByRole('radio', { name: 'By URL' }));
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe('CreateFeedPage', () => {
  it('requires only a URL by default', async () => {
    renderByUrl();

    expect(screen.getByRole('button', { name: 'Type Automatic' })).toBeTruthy();
    expect(screen.getByLabelText('Title (optional)').hasAttribute('required')).toBe(false);
    expect(screen.queryByRole('radiogroup', { name: 'Type' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Add feed' }));
    expect(screen.getByLabelText('URL').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getAllByRole('alert')).toHaveLength(1);

    fireEvent.change(screen.getByLabelText('URL'), { target: { value: 'javascript:alert(1)' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add feed' }));
    expect(screen.getByLabelText('URL').getAttribute('aria-invalid')).toBe('true');
    expect(create).not.toHaveBeenCalled();

    create.mockRejectedValueOnce(new Error('offline'));
    fireEvent.change(screen.getByLabelText('URL'), { target: { value: 'https://www.youtube.com/@gkfeed' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add feed' }));
    expect(await screen.findByText('Could not save feed source. Try again.')).toBeTruthy();
    expect(getControlValue(screen.getByLabelText('URL'))).toBe('https://www.youtube.com/@gkfeed');

    create.mockResolvedValueOnce([]);
    fireEvent.change(screen.getByLabelText('URL'), { target: { value: '  https://www.youtube.com/@gkfeed  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add feed' }));
    expect(await screen.findByText('Feed source saved.')).toBeTruthy();
    expect(create).toHaveBeenLastCalledWith({ url: 'https://www.youtube.com/@gkfeed' }, null);
    expect(getPreview).not.toHaveBeenCalled();
    expect(getControlValue(screen.getByLabelText('URL'))).toBe('');
  });

  it('passes YouTube tabs to the API without a metadata request', async () => {
    renderByUrl();
    create.mockResolvedValueOnce([]);
    const url = 'https://youtube.com/@gkfeed/shorts?si=shared';
    fireEvent.change(screen.getByLabelText('URL'), { target: { value: url } });
    fireEvent.click(screen.getByRole('button', { name: 'Add feed' }));

    expect(await screen.findByText('Feed source saved.')).toBeTruthy();
    expect(create).toHaveBeenCalledExactlyOnceWith({ url }, null);
    expect(getPreview).not.toHaveBeenCalled();
  });

  it('saves the title and type selected in the form', async () => {
    renderByUrl();

    expect(screen.getByRole('button', { name: 'Type Automatic' }).getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Type Automatic' }));
    expect(screen.getByRole('radiogroup', { name: 'Type' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'YouTube' }).getAttribute('value')).toBe('yt');
    for (const name of ['Author.Today', 'Telegram']) {
      expect(screen.queryByRole('radio', { name })).toBeNull();
    }
    expect((screen.getByRole('radio', { name: 'Automatic' }) as HTMLInputElement).checked).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Add feed' }));
    expect(screen.getByLabelText('Title (optional)').getAttribute('aria-invalid')).toBeNull();
    expect(screen.getByLabelText('URL').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getAllByRole('alert')).toHaveLength(1);

    const input = { title: 'News', type: 'yt', url: 'https://example.com/feed.xml' };
    create.mockResolvedValueOnce([]);
    fireEvent.change(screen.getByLabelText('Title (optional)'), { target: { value: '  News  ' } });
    fireEvent.click(screen.getByRole('radio', { name: 'YouTube' }));
    expect(screen.queryByRole('radiogroup', { name: 'Type' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Type YouTube' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('URL'), { target: { value: '  https://example.com/feed.xml  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add feed' }));
    expect(await screen.findByText('Feed source saved.')).toBeTruthy();
    expect(create).toHaveBeenLastCalledWith(input, null);
    expect(getPreview).not.toHaveBeenCalled();
    expect(getControlValue(screen.getByLabelText('Title (optional)'))).toBe('');
  });

  it.each([
    ['Instagram', { type: 'inst' }],
    ['Instagram stories', { type: 'stories' }],
    ['Instagram posts and stories', { types: ['inst', 'stories'] }],
    ['Automatic', {}],
  ])('saves the selected type without requiring a title: %s', async (label, selection) => {
    renderByUrl();
    create.mockResolvedValueOnce([]);
    fireEvent.click(screen.getByRole('button', { name: 'Type Automatic' }));
    fireEvent.click(screen.getByRole('radio', { name: label }));
    fireEvent.change(screen.getByLabelText('URL'), { target: { value: 'https://instagram.com/Example/' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add feed' }));

    expect(await screen.findByText('Feed source saved.')).toBeTruthy();
    expect(create).toHaveBeenCalledExactlyOnceWith({ url: 'https://instagram.com/Example/', ...selection }, null);
    expect(getPreview).not.toHaveBeenCalled();
  });
  it('uses the existing SoundCloud creation route with a profile URL only', async () => {
    renderByUrl();
    legacyCreate.mockResolvedValueOnce([]);
    fireEvent.change(screen.getByLabelText('URL'), { target: { value: 'https://soundcloud.com/example/tracks' } });
    expect(screen.getByRole('button', { name: 'Type SoundCloud' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Add feed' }));
    expect(await screen.findByText('Feed source saved.')).toBeTruthy();
    expect(legacyCreate).toHaveBeenCalledExactlyOnceWith({
      type: 'soundcloud', url: 'https://soundcloud.com/example/tracks', title: 'example',
    }, null);
    expect(create).not.toHaveBeenCalled();
    expect(getPreview).not.toHaveBeenCalled();
  });

});
