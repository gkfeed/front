import { useTranslation } from 'react-i18next';

import { useSpotifyTrack } from '../../hooks/useSpotifyTrack';
import { ExternalLinkMark, HeartIcon, PlusIcon } from '../Icons';

export function SpotifyTrackActions({ trackId }: { trackId: string }) {
  const { t } = useTranslation();
  const track = useSpotifyTrack(trackId);
  const busy = track.status === 'busy';

  return (
    <>
      {track.enabled && (
        <>
          <button type="button" className="ui-button--secondary" aria-pressed={track.liked} disabled={busy} onClick={track.toggleLike}>
            <HeartIcon filled={track.liked} />{t('preview.spotifyLike')}
          </button>
          {track.playlists ? (
            <select
              className="ui-button--secondary"
              aria-label={t('preview.spotifyChoosePlaylist')}
              disabled={busy}
              value=""
              onChange={(event) => void track.addToPlaylist(event.target.value)}
            >
              <option value="" disabled>{t('preview.spotifyChoosePlaylist')}</option>
              {track.playlists.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          ) : (
            <button type="button" className="ui-button--secondary" disabled={busy} onClick={track.loadPlaylists}>
              <PlusIcon />{t('preview.spotifyAdd')}
            </button>
          )}
        </>
      )}
      <a className="ui-button--secondary" href={`https://open.spotify.com/track/${trackId}`} target="_blank" rel="noreferrer">
        {t('preview.spotifyOpen')}<ExternalLinkMark />
      </a>
      {track.status === 'added' && <span role="status">{t('preview.spotifyAdded')}</span>}
      {track.status === 'failed' && <span className="field__error" role="alert">{t('preview.spotifyError')}</span>}
    </>
  );
}
