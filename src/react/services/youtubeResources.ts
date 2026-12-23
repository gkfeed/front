import {
  isYoutubeCommentsPreview,
  isYoutubeTimecodesPreview,
  type YoutubeCommentsPreview,
  type YoutubeTimecodesPreview,
} from '../../../shared/youtubeContracts';
import { createBffUrlLoader, type AbortablePreviewLoader } from './bffClient';

export const fetchYoutubeComments: AbortablePreviewLoader<YoutubeCommentsPreview> = createBffUrlLoader({
  endpoint: '/bff/youtube-comments',
  resourceName: 'YouTube comments',
  validate: isYoutubeCommentsPreview,
});

export const fetchYoutubeTimecodes: AbortablePreviewLoader<YoutubeTimecodesPreview> = createBffUrlLoader({
  endpoint: '/bff/youtube-timecodes',
  resourceName: 'YouTube timecodes',
  validate: isYoutubeTimecodesPreview,
});
