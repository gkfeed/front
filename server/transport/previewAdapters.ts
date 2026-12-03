import { fetchTikTokMedia } from '../preview/tiktokMedia.js';
import { fetchTikTokPlayback } from '../tiktokPlayback.js';
import { fetchTikTokComments } from '../tiktokComments.js';
import { fetchYoutubeComments } from '../youtubeComments.js';
import { fetchYoutubeTimecodes } from '../youtubeTimecodes.js';
import { resolveYoutubeChannel } from '../youtubeChannel.js';
import { fetchLiquipediaMatch } from '../preview/liquipedia.js';
import { fetchOpenGraph } from '../preview/openGraph.js';
import { fetchRedditPreviewImage } from '../preview/reddit.js';
import { fetchArticle } from '../preview/article.js';
import type { PreviewUseCases } from '../application/previewContracts.js';
import { fetchHltvLiveIndex } from '../preview/hltvLiveIndex.js';
import { fetchVkVideoSource, fetchVkVideoStream } from '../preview/vkVideo.js';
import { fetchSasflixMedia } from '../preview/sasflixMedia.js';

export const previewProviderPorts: PreviewUseCases = {
  article: fetchArticle,
  openGraph: fetchOpenGraph,
  liquipediaMatch: fetchLiquipediaMatch,
  tiktokPlayback: fetchTikTokPlayback,
  tiktokMedia: fetchTikTokMedia,
  tiktokComments: fetchTikTokComments,
  youtubeComments: fetchYoutubeComments,
  youtubeTimecodes: fetchYoutubeTimecodes,
  youtubeChannel: resolveYoutubeChannel,
  redditPreviewImage: fetchRedditPreviewImage,
  sasflixMedia: fetchSasflixMedia,
  vkVideoSource: fetchVkVideoSource,
  vkVideoStream: fetchVkVideoStream,
  hltvLiveIndex: fetchHltvLiveIndex,
};
