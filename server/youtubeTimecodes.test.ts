import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchYoutubeTimecodes, parseYoutubeTimecodes } from './youtubeTimecodes.js';

describe('parseYoutubeTimecodes', () => {
  it.each([0, '0'])('keeps the first real chapter at %j after invalid timestamps', (zero) => {
    const chapter = (simpleText: string, timeRangeStartMillis: unknown) => ({
      chapterRenderer: { title: { simpleText }, timeRangeStartMillis },
    });
    const invalid = ['', '  ', '0x10', '1e3', -1, 0.5, Number.MAX_SAFE_INTEGER + 1];
    expect(parseYoutubeTimecodes([
      ...invalid.map((value) => chapter('Broken', value)),
      chapter('Introduction', zero),
      chapter('Next', '1500'),
    ])).toEqual([
      { title: 'Introduction', seconds: 0, thumbnailUrl: null },
      { title: 'Next', seconds: 1, thumbnailUrl: null },
    ]);
  });

  it('extracts and orders chapter markers from the player response', () => {
    expect(parseYoutubeTimecodes({ markersMap: [{ value: { chapters: [
      { chapterRenderer: {
        title: { simpleText: 'Main topic' },
        timeRangeStartMillis: 270_000,
        thumbnail: { thumbnails: [{ url: '//i.ytimg.com/main.jpg' }] },
      } },
      { chapterRenderer: {
        title: { runs: [{ text: 'Introduction' }] },
        timeRangeStartMillis: '0',
      } },
    ] } }] })).toEqual([
      { title: 'Introduction', seconds: 0, thumbnailUrl: null },
      { title: 'Main topic', seconds: 270, thumbnailUrl: 'https://i.ytimg.com/main.jpg' },
    ]);
  });

  it('supports the macro marker format and ignores malformed markers', () => {
    expect(parseYoutubeTimecodes({ contents: [
      { macroMarkersListItemRenderer: {
        title: { simpleText: 'Highlights' },
        timeDescription: { simpleText: '1:02:03' },
      } },
      { macroMarkersListItemRenderer: {
        title: { simpleText: 'Broken' },
        timeDescription: { simpleText: '1:99' },
      } },
    ] })).toEqual([{ title: 'Highlights', seconds: 3723, thumbnailUrl: null }]);
  });
});

describe('fetchYoutubeTimecodes', () => {
  const videoUrl = 'https://www.youtube.com/watch?v=5pQO2pXevQs';
  const page = (chapters: unknown[]) => new Response(
    `<script>var ytInitialPlayerResponse = {};</script><script>var ytInitialData = ${JSON.stringify({ chapters })};</script>`,
  );
  const withChapters = () => page([{ chapterRenderer: {
    title: { simpleText: 'Introduction' }, timeRangeStartMillis: 0,
  } }]);
  const introduction = { title: 'Introduction', seconds: 0, thumbnailUrl: null };
  const mockFetch = () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  };

  afterEach(() => vi.unstubAllGlobals());

  it('asks once when the first page has chapters', async () => {
    const fetchMock = mockFetch().mockImplementation(async () => withChapters());
    await expect(fetchYoutubeTimecodes(videoUrl)).resolves.toEqual({ timecodes: [introduction] });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('asks again when YouTube omits the chapters', async () => {
    const fetchMock = mockFetch()
      .mockResolvedValueOnce(page([])).mockResolvedValueOnce(page([])).mockResolvedValueOnce(withChapters());
    await expect(fetchYoutubeTimecodes(videoUrl)).resolves.toEqual({ timecodes: [introduction] });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('stops after four pages without chapters', async () => {
    const fetchMock = mockFetch().mockImplementation(async () => page([]));
    await expect(fetchYoutubeTimecodes(videoUrl)).resolves.toEqual({ timecodes: [] });
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('keeps the empty result when a retry fails', async () => {
    const fetchMock = mockFetch().mockResolvedValueOnce(page([])).mockRejectedValueOnce(new Error('offline'));
    await expect(fetchYoutubeTimecodes(videoUrl)).resolves.toEqual({ timecodes: [] });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('reports a failed first request', async () => {
    mockFetch().mockRejectedValue(new Error('offline'));
    await expect(fetchYoutubeTimecodes(videoUrl)).rejects.toMatchObject({ kind: 'timecodes_fetch_failed' });
  });

  it('does not retry when a retry could outlast the request', async () => {
    const fetchMock = mockFetch().mockImplementation(async () => page([]));
    const context = {
      signal: new AbortController().signal,
      deadline: 0,
      remainingMs: (maximum = Number.POSITIVE_INFINITY) => Math.min(maximum, 7_000),
    };
    await expect(fetchYoutubeTimecodes(videoUrl, context)).resolves.toEqual({ timecodes: [] });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
