export type SpotifyEmbedController = {
  addListener: (
    event: 'playback_started' | 'playback_update',
    listener: (event: { data: { playingURI?: string } }) => void,
  ) => void;
  play: () => void;
  destroy: () => void;
};

type SpotifyEmbedOptions = {
  url: string;
  width: string | number;
  height: string | number;
};

export type SpotifyIframeApi = {
  createController: (
    element: HTMLElement,
    options: SpotifyEmbedOptions,
    callback: (controller: SpotifyEmbedController) => void,
  ) => void;
};

declare global {
  interface Window {
    onSpotifyIframeApiReady?: (api: SpotifyIframeApi) => void;
  }
}

const SPOTIFY_IFRAME_API_SRC = 'https://open.spotify.com/embed/iframe-api/v1';
let spotifyIframeApiPromise: Promise<SpotifyIframeApi> | null = null;
let cachedSpotifyApi: SpotifyIframeApi | null = null;

export function loadSpotifyIframeApi(): Promise<SpotifyIframeApi> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Spotify IFrame API requires a browser'));
  }
  if (cachedSpotifyApi) return Promise.resolve(cachedSpotifyApi);
  if (spotifyIframeApiPromise) return spotifyIframeApiPromise;

  spotifyIframeApiPromise = new Promise<SpotifyIframeApi>((resolve, reject) => {
    const previousReadyHandler = window.onSpotifyIframeApiReady;
    window.onSpotifyIframeApiReady = (api) => {
      previousReadyHandler?.(api);
      cachedSpotifyApi = api;
      resolve(api);
    };

    const watchScript = (script: HTMLScriptElement) => {
      script.addEventListener('error', () => {
        spotifyIframeApiPromise = null;
        reject(new Error('Failed to load Spotify IFrame API'));
      }, { once: true });
    };
    const appendScript = () => {
      const script = document.createElement('script');
      script.src = SPOTIFY_IFRAME_API_SRC;
      script.async = true;
      watchScript(script);
      document.head.appendChild(script);
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      `script[src="${SPOTIFY_IFRAME_API_SRC}"]`,
    );
    if (existingScript) {
      watchScript(existingScript);
      // Give a pending script time to initialize before retrying a missed callback.
      setTimeout(() => {
        if (cachedSpotifyApi) {
          resolve(cachedSpotifyApi);
          return;
        }
        if (existingScript.isConnected) {
          existingScript.remove();
          appendScript();
        }
      }, 50);
    } else {
      appendScript();
    }
  });

  spotifyIframeApiPromise.catch(() => {
    spotifyIframeApiPromise = null;
  });

  return spotifyIframeApiPromise;
}
