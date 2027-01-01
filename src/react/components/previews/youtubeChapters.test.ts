import { expect, it } from 'vitest';

import { getYoutubeChapters } from './youtubeChapters';

const timecode = (title: string, seconds: number) => ({ title, seconds, thumbnailUrl: null });

it('covers the whole video with sorted chapters', () => {
  expect(getYoutubeChapters([timecode('B', 60), timecode('A', 10), timecode('Late', 200)], 100)).toEqual([
    { title: null, start: 0, end: 10 },
    { title: 'A', start: 10, end: 60 },
    { title: 'B', start: 60, end: 100 },
  ]);
});

it('uses one untitled chapter without timecodes', () => {
  expect(getYoutubeChapters([], 100)).toEqual([{ title: null, start: 0, end: 100 }]);
});
