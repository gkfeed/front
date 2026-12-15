import { requestBffJson } from './bffClient';
import {
  isYoutubeTimecodesPreview,
  type YoutubeTimecodesPreview,
} from '../../../shared/youtubeContracts';

export async function fetchYoutubeTimecodes(
  url: string,
  signal: AbortSignal,
): Promise<YoutubeTimecodesPreview> {
  return requestBffJson({
    endpoint: '/bff/youtube-timecodes',
    input: url,
    resourceName: 'YouTube timecodes',
    validate: isYoutubeTimecodesPreview,
    signal,
  });
}
