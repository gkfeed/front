const API = 'https://api.spotify.com/v1';
const SCOPE = 'user-library-read user-library-modify playlist-read-private playlist-modify-public playlist-modify-private';

export type SpotifyPlaylist = { id: string; name: string };

export class SpotifyLibrary {
  constructor(private token: string, private expiresAt: number) {}

  get expired() {
    return Date.now() >= this.expiresAt;
  }

  async isLiked(trackId: string): Promise<boolean> {
    const [liked] = await (await this.request(`${API}/me/library/contains?uris=spotify:track:${trackId}`)).json();
    return liked;
  }

  setLiked(trackId: string, liked: boolean) {
    return this.request(`${API}/me/library?uris=spotify:track:${trackId}`, { method: liked ? 'PUT' : 'DELETE' });
  }

  async ownPlaylists(): Promise<SpotifyPlaylist[]> {
    const user = await (await this.request(`${API}/me`)).json();
    const playlists = [];
    for (let url = `${API}/me/playlists?limit=50`; url;) {
      const page = await (await this.request(url)).json();
      playlists.push(...page.items);
      url = page.next;
    }
    return playlists.filter((playlist) => playlist?.owner.id === user.id);
  }

  addToPlaylist(trackId: string, playlistId: string) {
    return this.request(`${API}/playlists/${playlistId}/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uris: [`spotify:track:${trackId}`] }),
    });
  }

  private async request(url: string, init: RequestInit = {}) {
    const response = await fetch(url, {
      ...init,
      headers: { ...init.headers, Authorization: `Bearer ${this.token}` },
    });
    if (response.status === 401) this.expiresAt = 0;
    if (!response.ok) throw new Error(`Spotify HTTP ${response.status}`);
    return response;
  }
}

/** Signs in with PKCE. Call it directly from a click, or the browser blocks the popup. */
export async function connectSpotify(clientId: string) {
  const popup = window.open('about:blank', '_blank', 'popup,width=520,height=720');
  if (!popup) throw new Error('Spotify popup blocked');
  try {
    const redirectUri = `${location.origin}/spotify-callback.html`;
    const state = crypto.randomUUID();
    const verifier = crypto.randomUUID() + crypto.randomUUID();
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    const challenge = btoa(String.fromCharCode(...new Uint8Array(hash)))
      .replaceAll('+', '-').replaceAll('/', '_').replace('=', '');
    popup.location.replace(`https://accounts.spotify.com/authorize?${new URLSearchParams({
      client_id: clientId,
      response_type: 'code',
      redirect_uri: redirectUri,
      scope: SCOPE,
      state,
      code_challenge_method: 'S256',
      code_challenge: challenge,
    })}`);

    const response = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      body: new URLSearchParams({
        client_id: clientId,
        grant_type: 'authorization_code',
        code: await waitForCode(popup, state),
        redirect_uri: redirectUri,
        code_verifier: verifier,
      }),
    });
    if (!response.ok) throw new Error('Spotify authorization failed');
    const { access_token, expires_in } = await response.json();
    return new SpotifyLibrary(access_token, Date.now() + expires_in * 1000);
  } finally {
    popup.close();
  }
}

function waitForCode(popup: Window, state: string) {
  const listening = new AbortController();
  return new Promise<string>((resolve, reject) => {
    const cancel = () => reject(new Error('Spotify authorization cancelled'));
    const timer = window.setInterval(() => { if (popup.closed) cancel(); }, 500);
    listening.signal.addEventListener('abort', () => window.clearInterval(timer));
    window.addEventListener('message', ({ origin, source, data }) => {
      if (origin !== location.origin || source !== popup || data.state !== state) return;
      if (data.code) resolve(data.code);
      else cancel();
    }, { signal: listening.signal });
  }).finally(() => listening.abort());
}
