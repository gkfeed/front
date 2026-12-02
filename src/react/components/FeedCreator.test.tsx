// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { OpenGraphPreview } from '../../../shared/previewContracts';
import { CreateFeedPage } from '../pages/CreateFeedPage';
import { createFeed, createFeedFromUrl } from '../services/feeds';
import { getFeedTypeSuggestion } from '../services/feedTypeSuggestion';
import { getOpenGraphPreview } from '../services/openGraph';
import { resolveYoutubeChannel } from '../services/youtubeChannel';
import { AppProviders } from '../state/AppProviders';
import { getControlValue } from '../testUtils';

vi.mock('../services/feeds');
vi.mock('../services/openGraph');
vi.mock('../services/feedTypeSuggestion');
vi.mock('../services/youtubeChannel');

const create = vi.mocked(createFeed);
const createLazy = vi.mocked(createFeedFromUrl);
const getPreview = vi.mocked(getOpenGraphPreview);
const detectType = vi.mocked(getFeedTypeSuggestion);

beforeEach(() => {
  detectType.mockResolvedValue({ type: 'web', confidence: 1 });
  getPreview.mockResolvedValue(preview(null));
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe('CreateFeedPage', () => {
  it('waits for Channel ID resolution before saving and keeps the manual title and type', async () => {
    let finishResolution!: (result: Awaited<ReturnType<typeof resolveYoutubeChannel>>) => void;
    vi.mocked(resolveYoutubeChannel).mockImplementationOnce(() => new Promise((resolve) => {
      finishResolution = resolve;
    }));
    render(<AppProviders><CreateFeedPage /></AppProviders>);
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'My games' } });
    fireEvent.change(screen.getByLabelText('URL'), {
      target: { value: 'https://www.youtube.com/@sendependa_dio_games/videos' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Type Web' }));
    fireEvent.click(screen.getByRole('radio', { name: 'YouTube' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add feed' }));
    expect(create).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Saving source' }).hasAttribute('disabled')).toBe(true);

    finishResolution({
      channelId: 'UC5TRrMsWLy7flttFTyS-bOA',
      url: 'https://www.youtube.com/channel/UC5TRrMsWLy7flttFTyS-bOA/videos',
    });
    expect(await screen.findByText('Feed source saved.')).toBeTruthy();
    expect(create).toHaveBeenCalledWith({
      title: 'My games', type: 'yt', url: 'https://www.youtube.com/channel/UC5TRrMsWLy7flttFTyS-bOA/videos',
    }, null);
  });

  it('keeps input and uses the existing save error when resolution fails, then allows retry', async () => {
    vi.mocked(resolveYoutubeChannel).mockRejectedValueOnce(new Error('HTTP 404'));
    render(<AppProviders><CreateFeedPage /></AppProviders>);
    const input = 'https://www.youtube.com/@sendependa_dio/videos';
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'My games' } });
    fireEvent.change(screen.getByLabelText('URL'), { target: { value: input } });
    fireEvent.click(screen.getByRole('button', { name: 'Add feed' }));

    expect(await screen.findByText('Could not save feed source. Try again.')).toBeTruthy();
    expect(getControlValue(screen.getByLabelText('URL'))).toBe(input);
    expect(getControlValue(screen.getByLabelText('Title'))).toBe('My games');
    expect(create).not.toHaveBeenCalled();
    expect(createLazy).not.toHaveBeenCalled();

    vi.mocked(resolveYoutubeChannel).mockResolvedValueOnce({
      channelId: 'UC5TRrMsWLy7flttFTyS-bOA',
      url: 'https://www.youtube.com/channel/UC5TRrMsWLy7flttFTyS-bOA/videos',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add feed' }));
    expect(await screen.findByText('Feed source saved.')).toBeTruthy();
    expect(create).toHaveBeenCalledOnce();
    expect(resolveYoutubeChannel).toHaveBeenCalledTimes(2);
  });

  it('shows one full form and saves its title, type, and URL', async () => {
    render(<AppProviders><CreateFeedPage /></AppProviders>);

    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.getByLabelText('Title')).toBeTruthy();
    expect(screen.getByLabelText('URL')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Type Web' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Type Web' }));
    expect(screen.getByRole('radiogroup', { name: 'Type' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'YouTube' }).getAttribute('value')).toBe('yt');
    expect(screen.getByRole('radio', { name: 'Author.Today' }).getAttribute('value')).toBe('author.today');
    fireEvent.click(screen.getByRole('radio', { name: 'YouTube' }));

    fireEvent.click(screen.getByRole('button', { name: 'Add feed' }));
    expect(screen.getByLabelText('Title').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByLabelText('URL').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getAllByRole('alert')).toHaveLength(2);

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: '  News  ' } });
    fireEvent.change(screen.getByLabelText('URL'), { target: { value: '  https://example.com/feed.xml  ' } });
    create.mockRejectedValueOnce(new Error('offline'));
    fireEvent.click(screen.getByRole('button', { name: 'Add feed' }));
    expect(await screen.findByText('Could not save feed source. Try again.')).toBeTruthy();

    create.mockResolvedValueOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Add feed' }));
    expect(await screen.findByText('Feed source saved.')).toBeTruthy();
    expect(create).toHaveBeenLastCalledWith({
      title: 'News',
      type: 'yt',
      url: 'https://example.com/feed.xml',
    }, null);
    expect(createLazy).not.toHaveBeenCalled();
    expect(getControlValue(screen.getByLabelText('Title'))).toBe('');
  });

  it('automatically selects the type and fills an empty title from URL metadata', async () => {
    detectType.mockResolvedValueOnce({ type: 'pornhub', confidence: 1 });
    getPreview.mockResolvedValueOnce(preview('Aquari'));
    render(<AppProviders><CreateFeedPage /></AppProviders>);

    fireEvent.change(screen.getByLabelText('URL'), {
      target: { value: 'https://de.pornhub.com/model/aquari' },
    });

    expect(await screen.findByText('Selected with 100% confidence.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Type PornHub' })).toBeTruthy();
    expect(getControlValue(screen.getByLabelText('Title'))).toBe('Aquari');
    expect(detectType).toHaveBeenCalledWith(
      'https://de.pornhub.com/model/aquari',
      '',
      expect.any(AbortSignal),
    );
    expect(getPreview).toHaveBeenCalledWith(
      'https://de.pornhub.com/model/aquari',
      expect.any(AbortSignal),
    );
  });

  it('allows selecting and saving Liveball manually', async () => {
    render(<AppProviders><CreateFeedPage /></AppProviders>);
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Football' } });
    fireEvent.change(screen.getByLabelText('URL'), { target: { value: 'https://liveball.sx/' } });
    fireEvent.click(screen.getByRole('button', { name: 'Type Web' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Liveball' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add feed' }));
    expect(await screen.findByText('Feed source saved.')).toBeTruthy();
    expect(create).toHaveBeenCalledWith({
      title: 'Football', type: 'liveball', url: 'https://liveball.sx/',
    }, null);
  });

  it('shows Liveball when the detector suggests it', async () => {
    detectType.mockResolvedValueOnce({ type: 'liveball', confidence: 0.9 });
    render(<AppProviders><CreateFeedPage /></AppProviders>);
    fireEvent.change(screen.getByLabelText('URL'), { target: { value: 'https://liveball.sx/' } });
    expect(await screen.findByRole('button', { name: 'Type Liveball' })).toBeTruthy();
  });

  it('lets the user select SoundCloud and requires a profile URL before saving', async () => {
    render(<AppProviders><CreateFeedPage /></AppProviders>);
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'synthlove' } });
    const urlField = screen.getByLabelText('URL');
    fireEvent.change(urlField, { target: { value: 'https://soundcloud.com/vgetnyl/ivycraft-tajp-trek' } });
    fireEvent.click(screen.getByRole('button', { name: 'Type Web' }));
    fireEvent.click(screen.getByRole('radio', { name: 'SoundCloud' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add feed' }));

    expect(screen.getByRole('alert').textContent).toBe('Enter a SoundCloud profile URL or its /tracks page.');
    expect(create).not.toHaveBeenCalled();

    const url = 'https://soundcloud.com/vgetnyl';
    fireEvent.change(urlField, { target: { value: url } });
    fireEvent.click(screen.getByRole('button', { name: 'Add feed' }));
    expect(await screen.findByText('Feed source saved.')).toBeTruthy();
    expect(create).toHaveBeenCalledWith({ title: 'synthlove', type: 'soundcloud', url }, null);
  });

  it('rejects a Boosty post URL and detects a corrected author URL before an immediate submit', async () => {
    render(<AppProviders><CreateFeedPage /></AppProviders>);
    const urlField = screen.getByLabelText('URL');
    const addFeed = screen.getByRole('button', { name: 'Add feed' });
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Hidden videos' } });
    fireEvent.change(urlField, { target: { value: 'https://boosty.to/2hidden/posts/447585f3-52b5-48ac-9f19-e3ed386375a3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Type Web' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Boosty' }));
    fireEvent.click(addFeed);

    expect(screen.getByRole('alert').textContent).toBe('Enter a Boosty author page URL, such as https://boosty.to/2hidden.');
    expect(create).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Type Boosty' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Web' }));
    const url = 'https://boosty.to/2hidden';
    fireEvent.change(urlField, { target: { value: url } });
    fireEvent.click(addFeed);
    expect(await screen.findByText('Feed source saved.')).toBeTruthy();
    expect(create).toHaveBeenCalledWith({ title: 'Hidden videos', type: 'boosty', url }, null);
  });

  it('does not replace a title entered by the user', async () => {
    detectType.mockResolvedValueOnce({ type: 'twitch', confidence: 0.91 });
    getPreview.mockResolvedValueOnce(preview('Generated channel name'));
    render(<AppProviders><CreateFeedPage /></AppProviders>);

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'My streams' } });
    fireEvent.change(screen.getByLabelText('URL'), { target: { value: 'https://twitch.tv/gkfeed' } });

    expect(await screen.findByText('Selected with 91% confidence.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Type Twitch' })).toBeTruthy();
    expect(getControlValue(screen.getByLabelText('Title'))).toBe('My streams');
  });

  it('keeps a manually selected type when detection finishes later', async () => {
    let finishDetection!: (suggestion: Awaited<ReturnType<typeof getFeedTypeSuggestion>>) => void;
    detectType.mockImplementationOnce(() => new Promise((resolve) => {
      finishDetection = resolve;
    }));
    render(<AppProviders><CreateFeedPage /></AppProviders>);

    fireEvent.change(screen.getByLabelText('URL'), {
      target: { value: 'https://example.com/feed.xml' },
    });
    await screen.findByText('Detecting...');
    fireEvent.click(screen.getByRole('button', { name: 'Type Web' }));
    fireEvent.click(screen.getByRole('radio', { name: 'YouTube' }));
    finishDetection({ type: 'twitch', confidence: 1 });

    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: 'Type YouTube' })).toBeTruthy();
    });
    expect(screen.queryByText('Selected with 100% confidence.')).toBeNull();
  });
});

function preview(title: string | null): OpenGraphPreview {
  return {
    url: 'https://example.com',
    title,
    description: null,
    image: null,
    video: null,
    siteName: null,
    type: null,
    providerData: null,
  };
}
