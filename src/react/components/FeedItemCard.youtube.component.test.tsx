// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { restoreLocalStorage, stubLocalStorage } from '../testUtils';
import { NsfwPreferencesContext } from '../state/nsfwPreferencesContext';
import type { YoutubePlayer } from '../services/youtubeIframeApi';
import { fetchYoutubeComments, fetchYoutubeTimecodes } from '../services/youtubeResources';
import { makeOpenGraphPreview } from '../../../dev/previewTestFixtures';
import { getPreview, item, preloadProviderCards, renderFeedItem } from './FeedItemCard.component.testUtils';
import { FeedItemCard } from './FeedItemCard';

vi.mock('../services/youtubeResources');

const youtubeUrl = 'https://www.youtube.com/watch?v=abc123xyz';
const youtubeItem = { ...item, link: youtubeUrl };
const progressKey = 'gkfeed.youtube-progress.v1.abc123xyz';

function openYoutubeCard() {
  const view = render(<FeedItemCard item={youtubeItem} />);
  fireEvent.click(screen.getByRole('button', { name: 'Play video Story' }));
  return view;
}

async function openYoutubeCardAndWaitForApi() {
  const view = openYoutubeCard();
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  return view;
}

function readYoutubeProgress() {
  return JSON.parse(localStorage.getItem(progressKey)!);
}

function seedYoutubeProgress() {
  localStorage.setItem(progressKey, JSON.stringify({ position: 108, duration: 3600, updatedAt: Date.now() }));
}

preloadProviderCards('youtube');

describe('FeedItemCard YouTube and general states', () => {
  beforeEach(() => {
    vi.mocked(fetchYoutubeComments).mockResolvedValue({ comments: [] });
    vi.mocked(fetchYoutubeTimecodes).mockResolvedValue({
      timecodes: [
        { title: 'Introduction', seconds: 0, thumbnailUrl: null },
        { title: 'Warmup', seconds: 30, thumbnailUrl: null },
        {
          title: 'Opening topic',
          seconds: 270,
          thumbnailUrl: 'https://i.ytimg.com/chapter.jpg',
        },
      ],
    });
    stubLocalStorage();
    Object.defineProperty(window, 'YT', {
      configurable: true,
      value: undefined,
    });
  });

  afterEach(() => {
    cleanup();
    restoreLocalStorage();
    Object.defineProperty(window, 'YT', {
      configurable: true,
      value: undefined,
    });
  });

  it('blurs supported NSFW sources by default', () => {
    const { container, rerender } = renderFeedItem({ link: 'https://www.pornhub.com/view_video.php?viewkey=123' });

    expect(container.querySelector('.reader-card--nsfw-blurred')).toBeTruthy();
    expect(screen.getByText('Hidden by settings')).toBeTruthy();

    rerender(<FeedItemCard item={{ ...item, link: 'https://porno365.example/video/123' }} />);

    expect(container.querySelector('.reader-card--nsfw-blurred')).toBeTruthy();
  });

  it('does not render NSFW cards in hide mode', () => {
    const { container } = render(
      <NsfwPreferencesContext value={{ nsfwMode: 'hide', setNsfwMode: vi.fn() }}>
        <FeedItemCard item={{
          ...item,
          link: 'https://www.pornhub.com/view_video.php?viewkey=123',
        }} />
      </NsfwPreferencesContext>,
    );

    expect(container.querySelector('.reader-card')).toBeNull();
    expect(getPreview).not.toHaveBeenCalled();
  });

  it('uses a max-resolution YouTube thumbnail with a 16:9 fallback', async () => {
    render(<FeedItemCard item={youtubeItem} />);

    const image = await screen.findByAltText('Preview for Story');
    expect(image.getAttribute('src')).toBe('https://i.ytimg.com/vi/abc123xyz/maxresdefault.jpg');

    fireEvent.error(image);

    expect(screen.getByAltText('Preview for Story').getAttribute('src'))
      .toBe('https://i.ytimg.com/vi/abc123xyz/mqdefault.jpg');
  });

  it('shows the original YouTube title from remote metadata', async () => {
    getPreview.mockResolvedValue(makeOpenGraphPreview({
      url: youtubeUrl,
      title: 'Оригинальное название',
      image: 'https://i.ytimg.com/vi/abc123xyz/hqdefault.jpg',
      siteName: 'YouTube',
      type: 'video',
    }));

    render(<FeedItemCard item={{
      ...youtubeItem,
      title: 'YT: Example Channel',
      text: 'Translated video title',
    }} />);

    expect(await screen.findByRole('heading', { name: 'Оригинальное название' })).toBeTruthy();
    expect(screen.queryByText('Translated video title')).toBeNull();
    expect(screen.getByText('Example Channel')).toBeTruthy();
  });

  it('rejects YouTube placeholder images that load successfully', () => {
    render(<FeedItemCard item={youtubeItem} />);

    const maxResolutionImage = screen.getByAltText('Preview for Story');
    Object.defineProperties(maxResolutionImage, {
      naturalWidth: { configurable: true, value: 120 },
      naturalHeight: { configurable: true, value: 90 },
    });
    fireEvent.load(maxResolutionImage);

    const fallbackImage = screen.getByAltText('Preview for Story');
    expect(fallbackImage.getAttribute('src'))
      .toBe('https://i.ytimg.com/vi/abc123xyz/mqdefault.jpg');
    Object.defineProperties(fallbackImage, {
      naturalWidth: { configurable: true, value: 120 },
      naturalHeight: { configurable: true, value: 90 },
    });
    fireEvent.load(fallbackImage);

    expect(screen.queryByAltText('Preview for Story')).toBeNull();
  });

  it('opens a YouTube player in theater mode when the card is clicked', () => {
    render(<FeedItemCard item={{ ...youtubeItem, text: 'Example video' }} />);

    fireEvent.click(screen.getByRole('button', { name: 'Play video Example video' }));

    const player = screen.getByTitle('Example video');
    expect(player.tagName).toBe('IFRAME');
    expect(player.getAttribute('src'))
      .toBe('https://www.youtube-nocookie.com/embed/abc123xyz?autoplay=1&rel=0&enablejsapi=1&controls=0');
    expect(player.getAttribute('allow')).toContain('autoplay');
    expect(screen.queryByAltText('Preview for Story')).toBeNull();
    expect(screen.getByRole('button', { name: 'Playback speed: 2x' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Exit theater mode' }).getAttribute('aria-pressed')).toBe('true');
    expect(document.documentElement.classList.contains('reader-theater-open')).toBe(true);
  });

  it('keeps both visible exit labels inside the accessible name', () => {
    openYoutubeCard();

    const name = 'Exit theater mode';
    const exit = screen.getByRole('button', { name });
    expect(exit.querySelector('.reader-card__exit-theater-short')?.textContent).toBe('Exit');
    expect(exit.querySelector('.reader-card__exit-theater-full')?.textContent).toBe(name);
  });

  it('replaces a blocked YouTube embed with a direct watch link', async () => {
    const player = makeYoutubePlayer(() => 0, () => 0);
    const playerEvents = installYoutubePlayer(player, { ready: false });

    await openYoutubeCardAndWaitForApi();
    act(() => playerEvents().onError({ data: 150, target: player }));

    expect(screen.queryByTitle('Story')).toBeNull();
    const link = screen.getByRole('link', { name: 'Watch on YouTube' });
    expect(link.querySelector('svg')).toBeTruthy();
    expect(link.getAttribute('href')).toBe(youtubeUrl);
    expect(link.getAttribute('target')).toBe('_blank');
  });

  it('replaces a YouTube bot-check embed that never becomes ready', async () => {
    vi.useFakeTimers();
    const player = makeYoutubePlayer(() => 0, () => 0);
    installYoutubePlayer(player, { ready: false });

    await openYoutubeCardAndWaitForApi();
    act(() => vi.advanceTimersByTime(10_000));

    expect(screen.getByRole('link', { name: 'Watch on YouTube' })).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('ad blocker');
    vi.useRealTimers();
  });

  it('loads YouTube comments on demand from the player toolbar', async () => {
    openYoutubeCard();
    expect(fetchYoutubeComments).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Show YouTube comments' }));

    expect(await screen.findByRole('complementary', { name: 'YouTube comments' })).toBeTruthy();
    expect(fetchYoutubeComments).toHaveBeenCalledWith(
      youtubeUrl,
      expect.any(AbortSignal),
    );
    expect(screen.getByRole('button', { name: 'Hide YouTube comments' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('names the like count for screen readers and hides it when there are no likes', async () => {
    const comment = { author: 'Viewer', text: 'Nice', avatarUrl: null, publishedTime: null };
    vi.mocked(fetchYoutubeComments).mockResolvedValueOnce({ comments: [
      { ...comment, id: '1', likeCount: '1.2K' },
      { ...comment, id: '2', likeCount: null },
    ] });
    openYoutubeCard();
    fireEvent.click(screen.getByRole('button', { name: 'Show YouTube comments' }));

    const [liked, plain] = await screen.findAllByRole('listitem');
    const likes = liked!.querySelector('small')!;
    expect(likes.textContent).toBe('Likes: 1.2K');
    expect(likes.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(plain!.querySelector('small')).toBeNull();
  });

  it('links to YouTube when the video has no comments', async () => {
    vi.mocked(fetchYoutubeComments).mockResolvedValueOnce({ comments: [] });
    openYoutubeCard();
    fireEvent.click(screen.getByRole('button', { name: 'Show YouTube comments' }));

    const link = await screen.findByRole('link', { name: 'Open on YouTube' });
    expect(screen.getByRole('heading', { level: 3, name: 'No comments available' })).toBeTruthy();
    expect(link.getAttribute('href')).toBe(`${youtubeUrl}#comments`);
    expect(link.getAttribute('rel')).toBe('noreferrer');
    expect(link.querySelector('svg')).toBeTruthy();
    expect(link.getAttribute('target')).toBe('_blank');
  });

  it('retries failed YouTube comments and keeps the focus in the panel', async () => {
    vi.mocked(fetchYoutubeComments)
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce(new Error('offline'));
    openYoutubeCard();
    fireEvent.click(screen.getByRole('button', { name: 'Show YouTube comments' }));
    const panel = screen.getByRole('complementary', { name: 'YouTube comments' });

    const retry = await screen.findByRole('button', { name: 'Try again' });
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(screen.getByRole('alert').textContent).toContain('Could not load comments');
    retry.focus();
    fireEvent.click(retry);
    expect(document.activeElement).toBe(panel);

    const secondRetry = await screen.findByRole('button', { name: 'Try again' });
    expect(document.activeElement).toBe(secondRetry);
    fireEvent.click(secondRetry);
    expect(await screen.findByRole('link', { name: 'Open on YouTube' })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(document.activeElement).toBe(panel);
  });

  it('loads video timecodes and seeks to the selected chapter', async () => {
    const player = makeYoutubePlayer(() => 120);
    installYoutubePlayer(player);
    openYoutubeCard();
    await act(async () => { await Promise.resolve(); });
    fireEvent.click(await screen.findByRole('button', { name: 'Show video timecodes' }));

    const timecode = await screen.findByRole('button', { name: 'Go to 4:30, Opening topic' });
    expect(fetchYoutubeTimecodes).toHaveBeenCalledWith(
      youtubeUrl,
      expect.any(AbortSignal),
    );
    expect(timecode.hasAttribute('disabled')).toBe(false);
    const pastTimecode = screen.getByRole('button', { name: 'Go to 0:00, Introduction' });
    expect(pastTimecode.hasAttribute('disabled')).toBe(false);
    const currentTimecode = screen.getByRole('button', { name: 'Go to 0:30, Warmup' });
    expect(currentTimecode.hasAttribute('disabled')).toBe(false);
    expect(currentTimecode.getAttribute('aria-current')).toBe('true');

    fireEvent.click(timecode);
    expect(player.seekTo).toHaveBeenCalledWith(270, true);

    fireEvent.click(pastTimecode);
    expect(player.seekTo).toHaveBeenLastCalledWith(0, true);
  });

  it('hides the timecodes button when the video has no timecodes', async () => {
    vi.mocked(fetchYoutubeTimecodes).mockResolvedValueOnce({ timecodes: [] });
    openYoutubeCard();
    await act(async () => { await Promise.resolve(); });
    expect(fetchYoutubeTimecodes).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Show video timecodes' })).toBeNull();
  });

  it('uses one side panel for YouTube timecodes and comments', async () => {
    openYoutubeCard();
    fireEvent.click(await screen.findByRole('button', { name: 'Show video timecodes' }));
    expect(screen.getByRole('complementary', { name: 'Video timecodes' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Show YouTube comments' }));

    expect(screen.queryByRole('complementary', { name: 'Video timecodes' })).toBeNull();
    expect(await screen.findByRole('complementary', { name: 'YouTube comments' })).toBeTruthy();
  });

  it('shows saved watch progress on the YouTube preview before the player opens', () => {
    seedYoutubeProgress();

    render(<FeedItemCard item={youtubeItem} />);

    const progress = screen.getByRole('img', { name: 'Continue from 1:48' });
    const fill = progress.querySelector('.reader-card__preview-progress-fill') as HTMLElement;
    expect(fill.style.width).toBe('3%');

    fireEvent.click(screen.getByRole('button', { name: 'Play video Story' }));
    expect(screen.queryByRole('button', { name: 'Continue from 1:48' })).toBeNull();
    expect(screen.getByTitle('Story').getAttribute('src')).toContain('start=108');
  });

  it('hides watch progress on the YouTube preview without saved progress', () => {
    render(<FeedItemCard item={youtubeItem} />);

    expect(screen.queryByRole('img', { name: 'Continue from 1:48' })).toBeNull();
    expect(document.querySelector('.reader-card__preview-progress')).toBeNull();
  });

  it('autoplays a YouTube video from its saved position on the first click without the API', () => {
    seedYoutubeProgress();

    openYoutubeCard();

    const iframe = screen.getByTitle('Story') as HTMLIFrameElement;
    const postMessage = vi.spyOn(iframe.contentWindow!, 'postMessage');
    const parameters = new URL(iframe.src).searchParams;
    expect(parameters.get('autoplay')).toBe('1');
    expect(parameters.get('start')).toBe('108');

    iframe.blur();
    fireEvent.keyDown(document.body, { key: ' ' });
    expect(postMessage).toHaveBeenCalledWith(
      JSON.stringify({ event: 'command', func: 'pauseVideo', args: [] }),
      '*',
    );
    expect(screen.queryByRole('button', { name: 'Continue from 1:48' })).toBeNull();
  });

  it('stores YouTube progress when the player pauses', async () => {
    const player = makeYoutubePlayer(() => 108);
    const playerEvents = installYoutubePlayer(player);

    await openYoutubeCardAndWaitForApi();
    act(() => playerEvents().onStateChange({ data: 2, target: player }));

    const iframe = screen.getByTitle('Story') as HTMLIFrameElement;
    const postMessage = vi.spyOn(iframe.contentWindow!, 'postMessage');
    iframe.blur();
    fireEvent.keyDown(document.body, { key: ' ' });

    expect(postMessage).toHaveBeenCalledWith(
      JSON.stringify({ event: 'command', func: 'playVideo', args: [] }),
      '*',
    );

    expect(readYoutubeProgress()).toMatchObject({ position: 108, duration: 3600 });
  });

  it('refreshes YouTube progress before saving on pagehide during playback', async () => {
    let currentTime = 108;
    let duration = 3600;
    const getCurrentTime = vi.fn(() => currentTime);
    const player = makeYoutubePlayer(getCurrentTime, () => duration);
    installYoutubePlayer(player);

    await openYoutubeCardAndWaitForApi();

    currentTime = 246;
    duration = 7200;
    window.dispatchEvent(new Event('pagehide'));

    expect(readYoutubeProgress()).toMatchObject({ position: 246, duration: 7200 });
    expect(getCurrentTime).toHaveBeenCalledTimes(2);
  });

  it('refreshes YouTube progress before the periodic save during playback', async () => {
    vi.useFakeTimers();
    let currentTime = 108;
    const player = makeYoutubePlayer(() => currentTime);
    installYoutubePlayer(player);

    await openYoutubeCardAndWaitForApi();

    currentTime = 246;
    act(() => vi.advanceTimersByTime(5000));

    expect(readYoutubeProgress()).toMatchObject({ position: 246, duration: 3600 });
  });

  it('refreshes YouTube progress before saving when the player unmounts during playback', async () => {
    let currentTime = 108;
    const player = makeYoutubePlayer(() => currentTime);
    installYoutubePlayer(player);

    const view = await openYoutubeCardAndWaitForApi();

    currentTime = 312;
    view.unmount();

    expect(readYoutubeProgress()).toMatchObject({ position: 312, duration: 3600 });
  });

  it('ignores state changes from a YouTube player after it unmounts', async () => {
    let currentTime = 108;
    const player = makeYoutubePlayer(() => currentTime);
    const playerEvents = installYoutubePlayer(player);

    const view = await openYoutubeCardAndWaitForApi();
    view.unmount();

    currentTime = 312;
    act(() => playerEvents().onStateChange({ data: 2, target: player }));

    expect(readYoutubeProgress()).toMatchObject({ position: 108, duration: 3600 });
  });

  it('resumes when the API is ready and preserves saved progress until playback starts', async () => {
    seedYoutubeProgress();
    let currentTime = 0;
    const player = makeYoutubePlayer(() => currentTime);
    const playerEvents = installYoutubePlayer(player, { ready: false });

    await openYoutubeCardAndWaitForApi();

    const iframe = screen.getByTitle('Story') as HTMLIFrameElement;
    expect(iframe.getAttribute('src')).toContain('autoplay=1');
    expect(player.seekTo).not.toHaveBeenCalled();
    act(() => playerEvents().onReady({ target: player }));
    expect(player.seekTo).toHaveBeenCalledWith(108, true);
    expect(player.playVideo).toHaveBeenCalledTimes(1);
    act(() => playerEvents().onStateChange({ data: 2, target: player }));
    window.dispatchEvent(new Event('pagehide'));

    expect(readYoutubeProgress()).toMatchObject({ position: 108, duration: 3600 });

    currentTime = 120;
    act(() => playerEvents().onStateChange({ data: 1, target: player }));
    act(() => playerEvents().onStateChange({ data: 2, target: player }));
    expect(readYoutubeProgress()).toMatchObject({ position: 120, duration: 3600 });
    expect(player.seekTo).toHaveBeenCalledTimes(1);
  });

  it('focuses the video in theater mode so Space controls playback', () => {
    openYoutubeCard();

    expect(document.activeElement).toBe(screen.getByTitle('Story'));
    expect(screen.getByRole('button', { name: 'Playback speed: 2x' }).getAttribute('aria-pressed'))
      .toBe('true');
  });

  it('seeks the YouTube video with the left and right arrow keys', async () => {
    const player = makeYoutubePlayer(() => 120, () => 600);
    installYoutubePlayer(player);

    openYoutubeCard();
    await act(async () => { await Promise.resolve(); });

    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    fireEvent.keyDown(window, { key: 'ArrowRight' });

    expect(player.seekTo).toHaveBeenNthCalledWith(1, 115, true);
    expect(player.seekTo).toHaveBeenNthCalledWith(2, 125, true);
  });

  it('preserves Space activation of focused YouTube theater controls', () => {
    openYoutubeCard();
    const iframe = screen.getByTitle('Story') as HTMLIFrameElement;
    const postMessage = vi.spyOn(iframe.contentWindow!, 'postMessage');

    for (const name of ['Playback speed: 2x', 'Show YouTube comments', 'Exit theater mode']) {
      const button = screen.getByRole('button', { name });
      button.focus();
      expect(fireEvent.keyDown(button, { key: ' ', code: 'Space' })).toBe(true);
    }
    expect(postMessage).not.toHaveBeenCalled();
  });

  it('keeps Space toggling playback when no theater control has focus', () => {
    openYoutubeCard();
    const iframe = screen.getByTitle('Story') as HTMLIFrameElement;
    const postMessage = vi.spyOn(iframe.contentWindow!, 'postMessage');
    iframe.blur();

    expect(fireEvent.keyDown(document.body, { key: ' ', code: 'Space' })).toBe(false);
    expect(postMessage).toHaveBeenCalledWith(expect.stringContaining('pauseVideo'), '*');
    fireEvent.keyDown(document.body, { key: ' ', code: 'Space' });
    expect(postMessage).toHaveBeenLastCalledWith(expect.stringContaining('playVideo'), '*');
  });

  it('toggles YouTube playback speed from the default 2x setting', () => {
    openYoutubeCard();
    const speedToggle = screen.getByRole('button', { name: 'Playback speed: 2x' });

    fireEvent.click(speedToggle);

    expect(screen.getByRole('button', { name: 'Playback speed: 1x' }).getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(screen.getByRole('button', { name: 'Playback speed: 1x' }));

    expect(screen.getByRole('button', { name: 'Playback speed: 2x' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('toggles theater mode without reloading the YouTube player', () => {
    render(<FeedItemCard item={{ ...youtubeItem, text: 'Example video' }} />);

    fireEvent.click(screen.getByRole('button', { name: 'Play video Example video' }));
    const player = screen.getByTitle('Example video');
    const collapseIcon = screen.getByRole('button', { name: 'Exit theater mode' }).querySelector('svg[aria-hidden="true"]')?.innerHTML;
    expect(collapseIcon).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Exit theater mode' }));

    expect(screen.getByTitle('Example video')).toBe(player);
    expect(screen.getByRole('button', { name: 'Enter theater mode' }).getAttribute('aria-pressed')).toBe('false');
    const expandIcon = screen.getByRole('button', { name: 'Enter theater mode' }).querySelector('svg[aria-hidden="true"]')?.innerHTML;
    expect(expandIcon).toBeTruthy();
    expect(expandIcon).not.toBe(collapseIcon);
    expect(document.documentElement.classList.contains('reader-theater-open')).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Enter theater mode' }));

    expect(screen.getByTitle('Example video')).toBe(player);
    expect(screen.getByRole('button', { name: 'Exit theater mode' })).toBeTruthy();
    expect(document.documentElement.classList.contains('reader-theater-open')).toBe(true);

    fireEvent.keyDown(window, { key: 'Escape' });

    expect(screen.getByTitle('Example video')).toBe(player);
    expect(screen.getByRole('button', { name: 'Enter theater mode' })).toBeTruthy();
    expect(document.documentElement.classList.contains('reader-theater-open')).toBe(false);
  });

  it('leaves clicks to YouTube until playback starts, then shows its own controls', async () => {
    const player = makeYoutubePlayer(() => 120);
    const playerEvents = installYoutubePlayer(player);
    await openYoutubeCardAndWaitForApi();
    expect(screen.queryByRole('slider')).toBeNull();

    act(() => playerEvents().onStateChange({ data: 1, target: player }));
    const iframe = screen.getByTitle('Story') as HTMLIFrameElement;
    const postMessage = vi.spyOn(iframe.contentWindow!, 'postMessage');
    const seek = screen.getByRole('slider', { name: 'Video position' });
    expect(seek.getAttribute('aria-valuetext')).toBe('2:00 of 1:00:00');

    fireEvent.change(seek, { target: { value: '300' } });
    expect(player.seekTo).toHaveBeenCalledWith(300, true);
    fireEvent.click(screen.getByRole('button', { name: 'Mute' }));
    expect(postMessage).toHaveBeenLastCalledWith(expect.stringContaining('"mute"'), '*');
    expect(screen.getByRole('button', { name: 'Unmute' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(postMessage).toHaveBeenLastCalledWith(expect.stringContaining('pauseVideo'), '*');
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(postMessage).toHaveBeenLastCalledWith(expect.stringContaining('playVideo'), '*');
  });

  it('shows its controls when playback began before the API connected', async () => {
    const player = { ...makeYoutubePlayer(() => 120), getPlayerState: () => 1 };
    installYoutubePlayer(player);
    await openYoutubeCardAndWaitForApi();

    expect(screen.getByRole('slider', { name: 'Video position' })).toBeTruthy();
  });

  it('seeks once when a drag on the video position ends', async () => {
    const player = makeYoutubePlayer(() => 120);
    const playerEvents = installYoutubePlayer(player);
    await openYoutubeCardAndWaitForApi();
    act(() => playerEvents().onStateChange({ data: 1, target: player }));
    const seek = screen.getByRole('slider', { name: 'Video position' });

    fireEvent.pointerDown(seek);
    fireEvent.change(seek, { target: { value: '300' } });
    fireEvent.change(seek, { target: { value: '400' } });
    expect(player.seekTo).not.toHaveBeenCalled();
    fireEvent.pointerUp(seek);

    expect(player.seekTo).toHaveBeenCalledTimes(1);
    expect(player.seekTo).toHaveBeenCalledWith(400, true);
  });

  it('hides its controls after inactivity, but not while paused or buffering', async () => {
    vi.useFakeTimers();
    const player = makeYoutubePlayer(() => 120);
    const playerEvents = installYoutubePlayer(player);
    const { container } = await openYoutubeCardAndWaitForApi();
    act(() => playerEvents().onStateChange({ data: 1, target: player }));
    const controls = container.querySelector<HTMLElement>('.youtube-controls')!;
    expect(controls.dataset.visible).toBeUndefined();

    fireEvent.pointerMove(controls);
    expect(controls.dataset.visible).toBe('true');
    act(() => vi.advanceTimersByTime(2500));
    expect(controls.dataset.visible).toBeUndefined();
    act(() => playerEvents().onStateChange({ data: 3, target: player }));
    expect(controls.dataset.visible).toBeUndefined();

    act(() => playerEvents().onStateChange({ data: 2, target: player }));
    act(() => vi.advanceTimersByTime(5000));
    expect(controls.dataset.visible).toBe('true');
    vi.useRealTimers();
  });

  it('switches to the YouTube controls and back at the current position', async () => {
    const player = makeYoutubePlayer(() => 120);
    const playerEvents = installYoutubePlayer(player);
    await openYoutubeCardAndWaitForApi();
    act(() => playerEvents().onStateChange({ data: 1, target: player }));

    fireEvent.click(screen.getByRole('button', { name: 'Show YouTube controls' }));
    let parameters = new URL((screen.getByTitle('Story') as HTMLIFrameElement).src).searchParams;
    expect(parameters.get('controls')).toBeNull();
    expect(parameters.get('start')).toBe('120');
    expect(screen.queryByRole('slider')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Hide YouTube controls' }));
    parameters = new URL((screen.getByTitle('Story') as HTMLIFrameElement).src).searchParams;
    expect(parameters.get('controls')).toBe('0');
    expect(screen.queryByRole('button', { name: 'Hide YouTube controls' })).toBeNull();
    await act(async () => { await Promise.resolve(); });
    act(() => playerEvents().onStateChange({ data: 1, target: player }));
    expect(screen.getByRole('slider', { name: 'Video position' })).toBeTruthy();
  });

  it('exposes the card action as a native button', () => {
    renderFeedItem({ link: 'https://youtu.be/abc123xyz' });

    const trigger = screen.getByRole('button', { name: 'Play video Story' });
    expect(trigger.tagName).toBe('BUTTON');
    expect(trigger.getAttribute('type')).toBe('button');
  });

  it('uses the BFF image when no local preview is available', async () => {
    getPreview.mockResolvedValue(makeOpenGraphPreview({
      url: item.link,
      title: item.title,
      image: 'https://example.com/cover.jpg',
      siteName: 'Example',
      type: 'article',
    }));

    renderFeedItem();

    const image = await screen.findByAltText('Preview for Story');
    expect(image.getAttribute('src')).toBe('https://example.com/cover.jpg');
    expect(image.closest('a')?.getAttribute('href')).toBe(item.link);
    expect(screen.getByRole('heading', { name: 'Story' })).toBeTruthy();
    expect(screen.queryByText('example.com')).toBeNull();
    expect(screen.queryByText('Feed #2')).toBeNull();
    expect(screen.queryByText(/read original/i)).toBeNull();
    expect(getPreview).toHaveBeenCalledWith(item.link, expect.any(AbortSignal));
  });

  it('defers remote previews until the card approaches the viewport', async () => {
    let reveal: () => void = () => undefined;
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback: IntersectionObserverCallback) {
        reveal = () => callback(
          [{ isIntersecting: true } as IntersectionObserverEntry],
          {} as IntersectionObserver,
        );
      }

      observe() {}
      disconnect() {}
    });
    getPreview.mockResolvedValue(makeOpenGraphPreview({
      url: item.link,
      title: item.title,
      image: 'https://example.com/lazy.jpg',
      siteName: 'Example',
      type: 'article',
    }));

    renderFeedItem();
    expect(getPreview).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Loading preview')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Story' })).toBeNull();

    act(reveal);

    expect(await screen.findByAltText('Preview for Story')).toBeTruthy();
    expect(screen.queryByLabelText('Loading preview')).toBeNull();
    expect(getPreview).toHaveBeenCalledTimes(1);
  });
});

function makeYoutubePlayer(getCurrentTime: () => number, getDuration = () => 3600): YoutubePlayer {
  return {
    getCurrentTime,
    getDuration,
    getPlayerState: vi.fn(() => -1),
    isMuted: vi.fn(() => false),
    setPlaybackRate: vi.fn(),
    seekTo: vi.fn(),
    playVideo: vi.fn(),
    destroy: vi.fn(),
  };
}

type PlayerEvents = ConstructorParameters<NonNullable<Window['YT']>['Player']>[1]['events'];

function installYoutubePlayer(player: YoutubePlayer, { ready = true } = {}) {
  let events: PlayerEvents;
  Object.defineProperty(window, 'YT', {
    configurable: true,
    value: {
      Player: vi.fn(function PlayerConstructor(_iframe: HTMLIFrameElement, options: { events: PlayerEvents }) {
        events = options.events;
        if (ready) events.onReady({ target: player });
        return player;
      }),
    },
  });
  return () => events;
}
