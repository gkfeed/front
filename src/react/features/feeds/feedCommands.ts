import type { SessionUser, FeedInput } from '../../types';
import {
  getEpicFreeGamesFeed,
  getSoundCloudProfileName,
  getSteamWishlistFeed,
  inferFeedSourceFromLazyUrl,
  inferFeedTitleFromUrl,
  inferInstagramFeedTitleFromUrl,
  normalizeInstagramFeedUrl,
  normalizeLazyFeedUrl,
  trimFeed,
  type FeedCreatorMode,
} from '../../domain/feedCreator';
import { LIVEBALL_FEED } from '../../domain/feedSubscriptionPresets';
import type { FeedCommandPort, FeedMetadataPort, FeedQueryPort } from '../featurePorts';
import type { FeedTypeSuggestion } from '../../../../shared/feedTypeSuggestion';
import { parseYoutubeChannelUrl, permanentYoutubeChannelUrl } from '../../../../shared/youtubeChannel';

export function createFeedCommandUseCases(
  port: FeedCommandPort,
  metadataPort: FeedMetadataPort,
  queryPort: FeedQueryPort,
) {
  async function suggestFeedType(url: string, title: string, signal?: AbortSignal): Promise<FeedTypeSuggestion> {
    if (getSoundCloudProfileName(url)) return { type: 'soundcloud', confidence: 1 };
    return metadataPort.getFeedTypeSuggestion(url, title, signal);
  }

  async function suggestFeedTitle(url: string, signal?: AbortSignal): Promise<string | null> {
    const instagramTitle = inferInstagramFeedTitleFromUrl(url);
    if (instagramTitle) return instagramTitle;

    try {
      const preview = await metadataPort.getOpenGraphPreview(url, signal);
      return preview.title?.trim() || inferFeedTitleFromUrl(url);
    } catch (error) {
      if (signal?.aborted) throw error;
      return inferFeedTitleFromUrl(url);
    }
  }
  function deleteFeedItem(id: number, user: SessionUser | null): Promise<void> {
    return port.deleteFeedItemById(id, user);
  }

  function deleteFeed(id: number, user: SessionUser | null): Promise<void> {
    return port.deleteFeedById(id, user);
  }

  async function saveFeed(
    feed: FeedInput,
    mode: FeedCreatorMode,
    user: SessionUser | null,
  ): Promise<void> {
    const normalizedFeed = trimFeed(feed);
    const youtubeChannel = parseYoutubeChannelUrl(normalizedFeed.url);
    if (youtubeChannel) {
      normalizedFeed.url = youtubeChannel.channelId
        ? permanentYoutubeChannelUrl(youtubeChannel.channelId, youtubeChannel.tab)
        : (await metadataPort.resolveYoutubeChannel(normalizedFeed.url)).url;
    }
    if (mode === 'extended') {
      const instagramUsername = normalizedFeed.type === 'inst'
        ? inferInstagramFeedTitleFromUrl(normalizedFeed.url)
        : null;
      if (!instagramUsername) {
        await port.createFeed(normalizedFeed, user);
        return;
      }

      const instagramFeed = {
        ...normalizedFeed,
        url: normalizeInstagramFeedUrl(normalizedFeed.url),
      };
      const existingFeeds = await queryPort.getAllFeeds(user);
      const exists = (type: string) => existingFeeds.some((existing) => (
        existing.type === type
        && inferInstagramFeedTitleFromUrl(existing.url)?.toLowerCase() === instagramUsername.toLowerCase()
      ));
      if (!exists('inst')) await port.createFeed(instagramFeed, user);
      if (!exists('stories')) {
        await port.createFeed({ ...instagramFeed, type: 'stories' }, user);
      }
      return;
    }

    const knownFeed = getEpicFreeGamesFeed(normalizedFeed.url) ?? getSteamWishlistFeed(normalizedFeed.url);
    if (knownFeed) {
      await port.createFeed(knownFeed, user);
      return;
    }

    const inferredSource = inferFeedSourceFromLazyUrl(normalizedFeed.url);
    if (!inferredSource) {
      await port.createFeedFromUrl({ url: normalizeLazyFeedUrl(normalizedFeed.url) }, user);
      return;
    }

    if (inferredSource.type === LIVEBALL_FEED.type) {
      await port.createFeed(LIVEBALL_FEED, user);
      return;
    }

    if (inferredSource.type === 'telegram' || inferredSource.type === 'soundcloud') {
      const title = await suggestFeedTitle(inferredSource.url)
        || (inferredSource.type === 'telegram' ? 'Telegram' : 'SoundCloud');
      await port.createFeed({ ...inferredSource, title }, user);
      return;
    }

    const metadata = await metadataPort.getOpenGraphPreview(inferredSource.url);
    const title = metadata.title?.trim();
    if (!title) throw new Error('YouTube channel title is unavailable');
    await port.createFeed({ ...inferredSource, title }, user);
  }

  return { deleteFeed, deleteFeedItem, saveFeed, suggestFeedTitle, suggestFeedType };
}
