import { useContext, useEffect, useState } from 'react';

import { connectSpotify, type SpotifyLibrary, type SpotifyPlaylist } from '../services/spotifyLibrary';
import { AuthContext } from '../state/authContext';
import type { SessionUser } from '../types';

// Share authorization between cards only for the lifetime of this login.
const libraries = new WeakMap<SessionUser, SpotifyLibrary>();

export function useSpotifyTrack(uri: string | null) {
  const user = useContext(AuthContext)?.user;
  const clientId = import.meta.env.VITE_SPOTIFY_CLIENT_ID;
  const [library, setLibrary] = useState(() => {
    const current = user && libraries.get(user);
    return current && !current.expired ? current : undefined;
  });
  const [liked, setLiked] = useState<boolean>();
  const [playlists, setPlaylists] = useState<SpotifyPlaylist[]>();
  const [added, setAdded] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!library || !uri) return;
    let active = true;
    void library.liked(uri).then(saved => {
      if (active) setLiked(saved);
    }).catch(() => {
      if (!active) return;
      setFailed(true);
      if (library.expired) setLibrary(undefined);
    });
    return () => { active = false; };
  }, [library, uri]);

  async function run(action: () => Promise<void>) {
    setFailed(false);
    setBusy(true);
    setAdded('');
    try {
      await action();
    } catch {
      setFailed(true);
      if (library?.expired) {
        setLibrary(undefined);
        setLiked(undefined);
        setPlaylists(undefined);
      }
    } finally {
      setBusy(false);
    }
  }

  return {
    configured: Boolean(clientId && user), connected: Boolean(library),
    liked, playlists, busy, failed, added,
    connect: () => run(async () => {
      if (!user) return;
      const next = await connectSpotify(clientId);
      libraries.set(user, next);
      setLibrary(next);
    }),
    toggleLike: () => run(async () => {
      if (!library || !uri) return;
      if (liked === undefined) {
        setLiked(await library.liked(uri));
        return;
      }
      await library.setLiked(uri, !liked);
      setLiked(!liked);
    }),
    loadPlaylists: () => run(async () => {
      if (library) setPlaylists(await library.playlists());
    }),
    add: (id: string) => run(async () => {
      const playlist = playlists?.find(item => item.id === id);
      if (!library || !uri || !playlist) return;
      await library.add(uri, id);
      setAdded(playlist.name);
      setPlaylists(undefined);
    }),
  };
}
