import { useContext, useEffect, useState } from 'react';

import { connectSpotify, type SpotifyLibrary, type SpotifyPlaylist } from '../services/spotifyLibrary';
import { AuthContext } from '../state/authContext';
import type { SessionUser } from '../types';

// Cards share one Spotify sign-in, which ends with the GKFEED session.
const libraries = new WeakMap<SessionUser, SpotifyLibrary>();

function getLibrary(user: SessionUser) {
  const library = libraries.get(user);
  return library?.expired ? undefined : library;
}

/** Actions for one track. The first action opens the Spotify sign-in. */
export function useSpotifyTrack(trackId: string) {
  const user = useContext(AuthContext)?.user;
  const clientId = import.meta.env.VITE_SPOTIFY_CLIENT_ID;
  const [liked, setLiked] = useState(false);
  const [playlists, setPlaylists] = useState<SpotifyPlaylist[]>();
  const [status, setStatus] = useState<'idle' | 'busy' | 'added' | 'failed'>(
    () => user && getLibrary(user) ? 'busy' : 'idle',
  );

  useEffect(() => {
    const library = user && getLibrary(user);
    if (!library) return;
    void library.isLiked(trackId).then(setLiked, () => {}).finally(() => setStatus('idle'));
  }, [user, trackId]);

  async function run(action: (library: SpotifyLibrary) => Promise<'idle' | 'added'>) {
    if (!user) return;
    setStatus('busy');
    try {
      let library = getLibrary(user);
      if (!library) {
        library = await connectSpotify(clientId);
        libraries.set(user, library);
        setLiked(await library.isLiked(trackId));
      }
      setStatus(await action(library));
    } catch {
      setStatus('failed');
    }
  }

  return {
    enabled: Boolean(clientId && user),
    liked,
    playlists,
    status,
    toggleLike: () => run(async (library) => {
      await library.setLiked(trackId, !liked);
      setLiked(!liked);
      return 'idle';
    }),
    loadPlaylists: () => run(async (library) => {
      setPlaylists(await library.ownPlaylists());
      return 'idle';
    }),
    addToPlaylist: (playlistId: string) => run(async (library) => {
      await library.addToPlaylist(trackId, playlistId);
      setPlaylists(undefined);
      return 'added';
    }),
  };
}
