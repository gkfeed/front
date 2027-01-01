import type { YoutubeTimecode } from '../../../../shared/youtubeContracts';

export type YoutubeChapter = { title: string | null; start: number; end: number };

/** Splits the whole video into chapters. A video without timecodes is one untitled chapter. */
export function getYoutubeChapters(timecodes: YoutubeTimecode[], duration: number): YoutubeChapter[] {
  const starts: { title: string | null; seconds: number }[] = timecodes
    .filter(({ seconds }) => seconds < duration)
    .sort((a, b) => a.seconds - b.seconds);
  if (starts[0]?.seconds !== 0) starts.unshift({ title: null, seconds: 0 });
  return starts.map(({ title, seconds }, index) => ({
    title,
    start: seconds,
    end: starts[index + 1]?.seconds ?? duration,
  }));
}
