import { describe, expect, it } from 'vitest';

import { parseYoutubeTimecodes } from './youtubeTimecodes.js';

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
