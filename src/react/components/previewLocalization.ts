import type { TFunction } from 'i18next';

import type { FeedItemPreview, FeedItemPreviewAlt } from '../domain/feedItemPreviewTypes';

export type LocalizedFeedItemPreview = Omit<FeedItemPreview, 'alt'> & { alt: string };

export function localizeFeedItemPreview(
  preview: FeedItemPreview,
  t: TFunction,
): LocalizedFeedItemPreview {
  return {
    ...preview,
    alt: getFeedItemPreviewAlt(preview.alt, t),
  };
}

const ALT_KEYS = {
  item: ['preview.for', 'preview.item'],
  video: ['preview.videoFor', 'preview.feedVideo'],
  youtube: ['preview.for', 'preview.youtubeVideo'],
  tiktok: ['preview.videoFor', 'preview.tiktokVideo'],
  matreshka: ['preview.for', 'preview.matreshkaVideo'],
  sasflix: ['preview.for', 'preview.sasflixVideo'],
  vk: ['preview.videoFor', 'preview.vkVideo'],
} as const;

function getFeedItemPreviewAlt(alt: FeedItemPreviewAlt, t: TFunction): string {
  if (alt.kind === 'twitch') return t('preview.twitchPreview', { channel: alt.channel });
  const [titledKey, untitledKey] = ALT_KEYS[alt.kind];
  return alt.title ? t(titledKey, { title: alt.title }) : t(untitledKey);
}
