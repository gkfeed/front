import type { FeedItemCardModel } from '../useFeedItemCardModel';
import { getSpotifyEmbed } from '../../domain/spotifyPreview';
import { getRedditStatus } from '../../../../shared/providerData/reddit';

export function getFeedItemCardClassNames(facts: FeedItemCardModel): readonly string[] {
  return [
    ...getProviderClassNames(facts),
    ...(facts.imagePreview.type !== 'none' ? ['reader-card--image-preview'] : []),
    ...(facts.imagePreview.type === 'generated' && facts.imagePreview.source === 'reddit'
      ? ['reader-card--reddit-preview']
      : []),
    ...(facts.imagePreview.type === 'hltv' ? ['reader-card--hltv-preview'] : []),
  ];
}

function getProviderClassNames(facts: FeedItemCardModel): readonly string[] {
  switch (facts.provider) {
    case 'generic':
      return [
        ...(facts.simpleImage ? ['reader-card--simple-image'] : []),
        ...(facts.simpleImage && !facts.isEpicGiveaway ? ['reader-card--generic-image'] : []),
      ];
    case 'hltv': return [];
    case 'instagram':
      return [
        'reader-card--short-video',
        'reader-card--instagram',
        ...(facts.media === 'photo'
          ? ['reader-card--instagram-photo', 'reader-card--portrait-image']
          : []),
      ];
    case 'liquipedia': return [
      'reader-card--liquipedia',
      ...(facts.liquipediaMatch ? ['reader-card--liquipedia-widget'] : []),
    ];
    case 'liveball': return [];
    case 'matreshka': return ['reader-card--matreshka', 'reader-card--player', 'reader-card--landscape-media'];
    case 'onefootball': return ['reader-card--onefootball'];
    case 'reddit': return [
      'reader-card--reddit',
      ...(getRedditStatus(facts.openGraphPreview?.providerData) === 'deleted'
        ? ['reader-card--reddit-deleted', 'reader-card--image-preview'] : []),
      ...(facts.simpleImage ? ['reader-card--simple-image'] : []),
    ];
    case 'rezka': return [
      'reader-card--rezka',
      ...(facts.simpleImage ? ['reader-card--simple-image'] : []),
    ];
    case 'sasflix': return ['reader-card--sasflix', 'reader-card--player', 'reader-card--landscape-media'];
    case 'spotify': return [
      ...(facts.simpleImage ? ['reader-card--simple-image'] : []),
      ...(getSpotifyEmbed(facts.item.link) ? ['reader-card--spotify'] : []),
    ];
    case 'tiktok': return ['reader-card--short-video', 'reader-card--tiktok'];
    case 'twitch': return ['reader-card--twitch', 'reader-card--player', 'reader-card--landscape-media'];
    case 'vk': return [
      'reader-card--vk',
      ...(facts.vkStatus === 'deleted' ? ['reader-card--vk-deleted'] : []),
    ];
    case 'youtube': return ['reader-card--youtube', 'reader-card--player', 'reader-card--landscape-media'];
    default: return assertNever(facts);
  }
}

function assertNever(value: never): never {
  throw new Error(`Unsupported feed item provider: ${JSON.stringify(value)}`);
}
