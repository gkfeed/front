const redirectUri = () => new URL('/spotify-callback.html', location.origin).href;

function base64Url(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function waitForCode(popup: Window, state: string): Promise<string> {
  return new Promise((resolve, reject) => {
    function finish(code?: string) {
      window.removeEventListener('message', receive);
      window.clearInterval(timer);
      if (code) resolve(code);
      else reject(new Error('Spotify authorization cancelled'));
    }
    function receive(event: MessageEvent) {
      if (event.origin === location.origin && event.source === popup
        && event.data?.type === 'spotify-authorization' && event.data.state === state) {
        finish(event.data.code);
      }
    }
    const deadline = Date.now() + 180_000;
    const timer = window.setInterval(() => {
      if (popup.closed || Date.now() > deadline) finish();
    }, 500);
    window.addEventListener('message', receive);
  });
}

export async function connectSpotify(clientId: string) {
  const popup = window.open('about:blank', '_blank', 'popup,width=520,height=720');
  if (!popup) throw new Error('Spotify popup blocked');
  try {
    const verifier = base64Url(crypto.getRandomValues(new Uint8Array(64)));
    const state = crypto.randomUUID();
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    const params = new URLSearchParams({
      client_id: clientId, response_type: 'code', redirect_uri: redirectUri(), state,
      code_challenge_method: 'S256', code_challenge: base64Url(new Uint8Array(hash)),
      scope: 'user-library-read user-library-modify playlist-read-private playlist-modify-public playlist-modify-private',
    });
    popup.location.replace(`https://accounts.spotify.com/authorize?${params}`);
    const code = await waitForCode(popup, state);
    const response = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'authorization_code', client_id: clientId, code,
        redirect_uri: redirectUri(), code_verifier: verifier,
      }),
    });
    if (!response.ok) throw new Error('Spotify authorization failed');
    const { access_token, expires_in } = await response.json();
    return new SpotifyLibrary(access_token, Date.now() + expires_in * 1000);
  } finally {
    popup.close();
  }
}

export type SpotifyPlaylist = { id: string; name: string };
type PlaylistPage = {
  items: (SpotifyPlaylist & { owner: { id: string } })[];
  next: string | null;
};

export class SpotifyLibrary {
  constructor(private token: string, private expiresAt: number) {}

  get expired() {
    return Date.now() >= this.expiresAt;
  }

  private async request(path: string, method = 'GET', body?: string) {
    const response = await fetch(`https://api.spotify.com/v1/${path}`, {
      method, body,
      headers: {
        Authorization: `Bearer ${this.token}`,
        ...(body && { 'Content-Type': 'application/json' }),
      },
    });
    if (response.status === 401) this.expiresAt = 0;
    if (!response.ok) throw new Error(`Spotify HTTP ${response.status}`);
    return response;
  }

  async liked(uri: string) {
    const response = await this.request(`me/library/contains?uris=${encodeURIComponent(uri)}`);
    const [saved] = await response.json();
    return saved as boolean;
  }

  setLiked(uri: string, liked: boolean) {
    return this.request(`me/library?uris=${encodeURIComponent(uri)}`, liked ? 'PUT' : 'DELETE');
  }

  async playlists() {
    const user = await (await this.request('me')).json();
    const playlists: SpotifyPlaylist[] = [];
    for (let offset = 0; ; offset += 50) {
      const response = await this.request(`me/playlists?limit=50&offset=${offset}`);
      const page: PlaylistPage = await response.json();
      playlists.push(...page.items.filter(item => item.owner.id === user.id));
      if (!page.next) return playlists;
    }
  }

  add(uri: string, playlistId: string) {
    return this.request(`playlists/${encodeURIComponent(playlistId)}/items`, 'POST', JSON.stringify({ uris: [uri] }));
  }
}
