import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { isAppleMobileDevice } from '../../domain/device';
import { useSpotifyTrack } from '../../hooks/useSpotifyTrack';
import {
  loadSpotifyIframeApi,
  type SpotifyEmbedController,
} from '../../services/spotifyIframeApi';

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
  trackIds,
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
    const single = trackIds?.length === 1 ? trackIds[0] : null;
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
  trackIds?: string[];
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
  const [selected, setSelected] = useState('');
  const trackId = embedUrl.match(/\/track\/([A-Za-z0-9]{22})$/)?.[1];
  const [track, setTrack] = useState(trackId ? `spotify:track:${trackId}` : null);
  const apiPlayerRef = useRef<HTMLDivElement>(null);
  const [isApiPlayerReady, setIsApiPlayerReady] = useState(false);

  useEffect(() => {
    const playerElement = apiPlayerRef.current;
    if (!playerElement || (isAppleMobileDevice() && trackId)) return;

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
          const updateTrack = ({ data }: { data: { playingURI?: string } }) => {
            if (isDisposed || !data.playingURI) return;
            if (/^spotify:track:[A-Za-z0-9]{22}$/.test(data.playingURI)) {
              setTrack(data.playingURI);
              setSelected('');
            } else if (!trackId) {
              setTrack(null);
            }
          };
          nextController.addListener('playback_started', updateTrack);
          nextController.addListener('playback_update', updateTrack);
          if (!isAppleMobileDevice()) nextController.play();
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
  }, [embedHeight, spotifyUrl, trackId]);

  const target = track ?? (selected ? `spotify:track:${selected}` : null);
  return (
    <>
      <div
        className="reader-card__preview reader-card__preview--spotify-player"
        data-track-size={trackId ? embedHeight : undefined}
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
      {!track && (
        <div className="reader-card__spotify-actions">
          {trackIds?.length ? (
            <select
              aria-label={t('preview.spotifySelectTrack')}
              value={selected}
              onChange={event => setSelected(event.target.value)}
            >
              <option value="">{t('preview.spotifySelectTrack')}</option>
              {trackIds.map((id, index) => (
                <option key={index} value={id}>{t('preview.spotifyTrackNumber', { number: index + 1 })}</option>
              ))}
            </select>
          ) : (
            <input
              type="url"
              aria-label={t('preview.spotifyPaste')}
              placeholder={t('preview.spotifyPaste')}
              onChange={event => setSelected(event.target.value.trim()
                .match(/^https:\/\/open\.spotify\.com\/(?:intl-[^/]+\/)?track\/([A-Za-z0-9]{22})(?:[?#].*)?$/)?.[1] ?? '')}
            />
          )}
        </div>
      )}
      <SpotifyTrackActions key={target} uri={target} />
    </>
  );
}

function SpotifyTrackActions({ uri }: { uri: string | null }) {
  const { t } = useTranslation();
  const track = useSpotifyTrack(uri);
  const [hint, setHint] = useState<'like' | 'playlist'>();
  const unavailable = !uri || track.busy;
  const showActions = track.connected && uri;
  return (
    <div className="reader-card__spotify-actions">
      {showActions ? (
        <>
          <button
            type="button"
            aria-pressed={track.liked}
            disabled={track.busy || (track.liked === undefined && !track.failed)}
            onClick={track.toggleLike}
          >
            {track.liked === undefined && track.failed ? t('preview.spotifyRetry') : (
              track.liked ? t('preview.spotifyUnlike') : t('preview.spotifyLike')
            )}
          </button>
          {track.playlists ? (
            <select
              aria-label={t('preview.spotifyAdd')}
              disabled={track.busy || !track.playlists.length}
              value=""
              onChange={event => void track.add(event.target.value)}
            >
              <option value="" disabled>
                {track.playlists.length ? t('preview.spotifyChoose') : t('preview.spotifyEmpty')}
              </option>
              {track.playlists.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          ) : (
            <button type="button" disabled={track.busy} onClick={track.loadPlaylists}>
              {t('preview.spotifyAdd')}
            </button>
          )}
        </>
      ) : (
        <>
          <button type="button" disabled={unavailable} onClick={() => setHint('like')}>
            {t('preview.spotifyLike')}
          </button>
          <button type="button" disabled={unavailable} onClick={() => setHint('playlist')}>
            {t('preview.spotifyAdd')}
          </button>
          {track.configured && !track.connected && (
            <button type="button" disabled={track.busy} onClick={track.connect}>
              {t('preview.spotifyConnect')}
            </button>
          )}
        </>
      )}
      {uri && (
        <a href={`https://open.spotify.com/track/${uri.slice('spotify:track:'.length)}`} target="_blank" rel="noreferrer">
          {t('preview.spotifyOpen')}
        </a>
      )}
      {!showActions && hint && (
        <span role="status">{track.configured ? t('preview.spotifyLoginHint') : (
          hint === 'like' ? t('preview.spotifyLikeHint') : t('preview.spotifyPlaylistHint')
        )}</span>
      )}
      {track.failed && <span role="alert">{t('preview.spotifyError')}</span>}
      {track.added && <span role="status">{t('preview.spotifyAdded', { name: track.added })}</span>}
    </div>
  );
}
