import { isTikTokCommentsPreview, type TikTokCommentsPreview } from '../../../shared/tiktokContracts';
import { createBffUrlLoader, type AbortablePreviewLoader } from './bffClient';

export const fetchTikTokComments: AbortablePreviewLoader<TikTokCommentsPreview> = createBffUrlLoader({
  endpoint: '/bff/tiktok-comments',
  resourceName: 'TikTok comments',
  validate: isTikTokCommentsPreview,
});
