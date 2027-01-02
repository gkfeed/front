import type { FeedItemCardModel } from '../useFeedItemCardModel';
import { isFeedErrorLink } from '../../domain/feedItemUrls';
import { getSpotifyEmbed } from '../../domain/spotifyPreview';
import { getRedditStatus } from '../../../../shared/providerData/reddit';

const PLAYER_CLASS_NAMES = 'reader-card--player reader-card--landscape-media';

export function getFeedItemCardClassNames(facts: FeedItemCardModel): string[] {
  const { imagePreview } = facts;
  return [
    ...getProviderClassNames(facts),
    isFeedErrorLink(facts.item.link) && 'reader-card--feed-error',
    imagePreview.type !== 'none' && 'reader-card--image-preview',
    imagePreview.type === 'generated' && imagePreview.source === 'reddit' && 'reader-card--reddit-preview',
    imagePreview.type === 'hltv' && 'reader-card--hltv-preview',
  ].filter((name) => name !== false);
}

function getProviderClassNames(facts: FeedItemCardModel): readonly (string | false)[] {
  const simpleImage = 'simpleImage' in facts && facts.simpleImage && 'reader-card--simple-image';
  switch (facts.provider) {
    case 'generic': return [simpleImage, facts.simpleImage && !facts.isEpicGiveaway && 'reader-card--generic-image'];
    case 'hltv':
    case 'liveball': return [];
    case 'instagram': return [
      'reader-card--short-video reader-card--instagram',
      facts.media === 'photo' && 'reader-card--instagram-photo reader-card--portrait-image',
    ];
    case 'liquipedia': return ['reader-card--liquipedia', facts.liquipediaMatch !== null && 'reader-card--liquipedia-widget'];
    case 'reddit': return [
      'reader-card--reddit',
      getRedditStatus(facts.openGraphPreview?.providerData) === 'deleted' && 'reader-card--reddit-deleted reader-card--image-preview',
      simpleImage,
    ];
    case 'rezka': return ['reader-card--rezka', simpleImage];
    case 'spotify': return [simpleImage, getSpotifyEmbed(facts.item.link) !== null && 'reader-card--spotify'];
    case 'tiktok': return ['reader-card--short-video reader-card--tiktok'];
    case 'vk': return ['reader-card--vk', facts.vkStatus === 'deleted' && 'reader-card--vk-deleted'];
    case 'onefootball': return ['reader-card--onefootball'];
    case 'kick':
    case 'matreshka':
    case 'sasflix':
    case 'twitch':
    case 'youtube': return [`reader-card--${facts.provider} ${PLAYER_CLASS_NAMES}`];
  }
}
