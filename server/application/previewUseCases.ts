import type { PreviewUseCases } from './previewContracts.js';

export type PreviewConcurrencyLimiter = <T>(load: () => Promise<T>) => Promise<T>;

export function createPreviewUseCases(
  ports: PreviewUseCases,
  limit: PreviewConcurrencyLimiter = (load) => load(),
): PreviewUseCases {
  const withLimit = <Args extends unknown[], Result>(load: (...args: Args) => Promise<Result>) =>
    (...args: Args) => limit(() => load(...args));

  return {
    article: withLimit(ports.article),
    openGraph: withLimit(ports.openGraph),
    liquipediaMatch: withLimit(ports.liquipediaMatch),
    tiktokPlayback: withLimit(ports.tiktokPlayback),
    tiktokComments: withLimit(ports.tiktokComments),
    youtubeComments: withLimit(ports.youtubeComments),
    youtubeTimecodes: withLimit(ports.youtubeTimecodes),
    youtubeChannel: withLimit(ports.youtubeChannel),
    redditPreviewImage: withLimit(ports.redditPreviewImage),
    tiktokMedia: withLimit(ports.tiktokMedia),
    sasflixMedia: withLimit(ports.sasflixMedia),
    vkVideoSource: withLimit(ports.vkVideoSource),
    vkVideoStream: withLimit(ports.vkVideoStream),
    hltvLiveIndex: withLimit(ports.hltvLiveIndex),
  };
}
