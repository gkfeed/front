import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';

import { isAppleMobileDevice } from '../../domain/device';
import {
  loadSpotifyIframeApi,
  type SpotifyEmbedController,
} from '../../services/spotifyIframeApi';
import { SpotifyTrackActions } from './SpotifyTrackActions';

type SpotifyPlaylistPreviewProps = {
  trackIds?: string[];
  embedUrl: string;
  embedHeight: 152 | 352;
  spotifyUrl: string;
  imageSrc: string;
  imageAlt: string;
  title: string;
  onPreviewError: () => void;
  releaseDate?: {
    dateTime: string;
    text: string;
    ariaLabel: string;
  };
};

export function SpotifyPlaylistPreview({
  trackIds = [],
  embedUrl,
  embedHeight,
  spotifyUrl,
  imageSrc,
  imageAlt,
  title,
  onPreviewError,
  releaseDate,
}: SpotifyPlaylistPreviewProps) {
  const { t } = useTranslation();
  const [activeEmbedUrl, setActiveEmbedUrl] = useState<string | null>(null);

  if (activeEmbedUrl === embedUrl) {
    // Open a single as its track, so Spotify's own save button also applies to the track.
    const single = trackIds.length === 1 ? trackIds[0] : null;
    return (
      <SpotifyEmbedPlayer
        trackIds={trackIds}
        embedUrl={single ? `https://open.spotify.com/embed/track/${single}` : embedUrl}
        embedHeight={embedHeight}
        spotifyUrl={single ? `https://open.spotify.com/track/${single}` : spotifyUrl}
        title={t('preview.spotifyPlayer', { title })}
      />
    );
  }

  return (
    <button
      type="button"
      className="reader-card__preview reader-card__preview--spotify-trigger"
      aria-label={t('preview.playSpotify', { title })}
      onClick={() => setActiveEmbedUrl(embedUrl)}
    >
      <img
        src={imageSrc}
        alt={imageAlt}
        referrerPolicy="no-referrer"
        onError={onPreviewError}
      />
      {releaseDate ? (
        <time
          className="reader-card__spotify-release-date"
          dateTime={releaseDate.dateTime}
          aria-label={releaseDate.ariaLabel}
        >
          {releaseDate.text}
        </time>
      ) : null}
    </button>
  );
}

type SpotifyEmbedPlayerProps = {
  trackIds: string[];
  embedUrl: string;
  embedHeight: 152 | 352;
  spotifyUrl: string;
  title: string;
};

function SpotifyEmbedPlayer({
  trackIds,
  embedUrl,
  embedHeight,
  spotifyUrl,
  title,
}: SpotifyEmbedPlayerProps) {
  const { t } = useTranslation();
  const [trackId, setTrackId] = useState(embedUrl.match(/\/track\/(.+)$/)?.[1] ?? '');
  const apiPlayerRef = useRef<HTMLDivElement>(null);
  const [isApiPlayerReady, setIsApiPlayerReady] = useState(false);

  useEffect(() => {
    const playerElement = apiPlayerRef.current;
    if (!playerElement || isAppleMobileDevice()) return;

    let controller: SpotifyEmbedController | null = null;
    let isDisposed = false;

    void loadSpotifyIframeApi()
      .then((api) => {
        if (isDisposed || !playerElement.isConnected) return;
        api.createController(playerElement, {
          url: spotifyUrl,
          width: '100%',
          height: embedHeight,
        }, (nextController) => {
          if (isDisposed) {
            nextController.destroy();
            return;
          }
          controller = nextController;
          nextController.addListener('playback_update', ({ data }) => {
            // Signed-in listeners may get the album URI here. They choose the track themselves.
            const playing = data.playingURI?.match(/^spotify:track:(.+)$/)?.[1];
            if (playing && !isDisposed) setTrackId(playing);
          });
          nextController.play();
          setIsApiPlayerReady(true);
        });
      })
      .catch(() => {
        // The ordinary iframe remains available when the optional API is blocked.
      });

    return () => {
      isDisposed = true;
      controller?.destroy();
    };
  }, [embedHeight, spotifyUrl]);

  return (
    <>
      <div
        className="reader-card__preview reader-card__preview--spotify-player"
        style={{ '--spotify-height': `${embedHeight}px` } as CSSProperties}
      >
        <iframe
          src={embedUrl}
          title={title}
          height={embedHeight}
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          allowFullScreen
          loading="lazy"
          hidden={isApiPlayerReady}
        />
        <div
          ref={apiPlayerRef}
          className="reader-card__spotify-api-player"
          hidden={!isApiPlayerReady}
        />
      </div>
      <div className="reader-card__spotify-actions">
        {trackIds.length > 1 && (
          <select
            className="ui-button--secondary"
            aria-label={t('preview.spotifyChooseTrack')}
            value={trackIds.includes(trackId) ? trackId : ''}
            onChange={(event) => setTrackId(event.target.value)}
          >
            <option value="" disabled>{t('preview.spotifyChooseTrack')}</option>
            {trackIds.map((id, index) => (
              <option key={id} value={id}>{t('preview.spotifyTrackNumber', { number: index + 1 })}</option>
            ))}
          </select>
        )}
        {trackId && <SpotifyTrackActions key={trackId} trackId={trackId} />}
      </div>
    </>
  );
}
