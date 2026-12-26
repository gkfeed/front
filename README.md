# GKFEED Front

React + Vite frontend for managing GKFEED feed sources.

## Development server

Run `npm run dev` (or `make dev`) and open `http://localhost:4200/`. This starts both the Vite
frontend and the TypeScript BFF, and both reload when their source files change.
The BFF listens on `http://localhost:3000` with npm and `http://localhost:3100`
with Make by default.

Set `BFF_PORT=<port>` to select a different BFF port. You can also run
`npm run dev:front` and `npm run dev:bff` separately.

HLTV sometimes blocks requests from local development IPs. `npm run dev` falls back to the
hosted BFF for HLTV previews when the local fetch fails. Set
`HLTV_PREVIEW_FALLBACK_ORIGIN` to change that origin, or to an empty value to disable the fallback.

The dev server listens on `0.0.0.0`, so it is also reachable from your local network at `http://<your-lan-ip>:4200/` or, when `gkfeed.local` resolves to this machine, at `http://gkfeed.local:4200/`. Vite allows the `gkfeed.local` host header for this LAN setup. Set `FRONT_HOST` or `FRONT_PORT` when invoking `make dev` to override the frontend bind address or port.

Browser API requests use same-origin `/api/v1` and `/api/v2`. In production, the
public reverse proxy must route both to the Go API. In development, Vite forwards
them to `https://feed.gws.freemyip.com`.

The dev proxy preserves `Origin` and removes only `Secure` from the
`gkfeed.session` cookie on local HTTP, including when the API clears it. The API
must allow the exact origin used for local sign-in. Password sign-in works through
the proxy without a local Go backend or certificates. Passkey sign-in needs a
secure context and a compatible WebAuthn RP. The hosted API's production passkeys
are scoped to its public HTTPS origin.

Existing stored passwords are removed when the app starts. Sign in once after the
update to create a browser session.

## Spotify track actions

To like tracks and add them to playlists from the Reader, enable the Web API in
a Spotify developer app and set its public client ID as `VITE_SPOTIFY_CLIENT_ID`
at build time (`.env` works for Vite and Docker Compose). Register
`https://<frontend-host>/spotify-callback.html` as a redirect URI, plus
`http://127.0.0.1:4200/spotify-callback.html` for local development. Without
a client ID, the player only links to the current track.

## Build

Run `npm run build` to create a production build in `dist/`.

Run `npm start` after building to serve both the frontend and BFF on port 3000.
Set `PORT` to use a different port.

If the BFF runs behind a reverse proxy, set `BFF_TRUSTED_PROXY_CIDRS` to the comma-separated
IP addresses or CIDR ranges of proxies that connect directly to the BFF. The proxy must append
the client address to `X-Forwarded-For`. Direct connections and requests from unlisted proxies
ignore that header. Docker Compose passes this setting from its environment or `.env`.

## Feed creation

The form requests a type suggestion from the BFF after 500 ms of inactivity.
It also fills an empty title from the Instagram username, Open Graph title,
or URL. Manual edits take precedence. Submission sends one `POST /api/v2/feeds` request. The URL is required. A title
and type can be supplied manually. When either is omitted, the API resolves it.
Automatic type detection uses `OPENROUTER_API_KEY` on the feed API server.

The API normalizes YouTube channel URLs while preserving the selected tab.
It can create Instagram posts and stories together and returns each result in
the `results` array. Existing subscriptions retain their titles and count as
successful results. This requires the unified creation contract from
[API PR #14](https://github.com/gkfeed/api/pull/14).

The creation picker and presets offer types supported by the v2 API catalog.
Author.Today, Telegram, Steam Wishlist, Epic Games Store, Liveball and SoundCloud
are absent from that catalog. Existing subscriptions remain available.

## BFF metadata routes

The BFF also exposes `/bff/youtube-channel` for channel resolution and
`/bff/feed-type` for type suggestions. The suggestion route uses
`OPENROUTER_API_KEY` from the BFF environment or local `.env` file.
The creator uses the Jev suggestion when its confidence is at least 0.35 and
the type is supported. Otherwise the API handles automatic detection on submit.

## Open Graph preview

The BFF exposes the Open Graph metadata route:

```text
GET /bff/open-graph?url=https%3A%2F%2Fexample.com%2Farticle
```

It returns the final page URL plus its title, description, image, video, site
name, and Open Graph type. The parser uses the same crawler request profile and
Open Graph/Twitter metadata fallbacks as gkbot. Only public HTTP(S) pages are
fetched; private/local addresses, non-HTML responses, large pages, and slow
responses are rejected.

Reddit post previews use Old Reddit's title, video poster, and HLS stream so
videos play inline with audio. If Old Reddit is unavailable, the crawler page
provides a fallback preview. Post titles remain visible beneath the media.
Generated Reddit cards from `share.redd.it` are loaded through
`/bff/reddit-preview-image`, which applies the same crawler request headers
as gkbot. That image proxy only accepts Reddit's generated preview URLs.
HLTV match cards use the parsed teams and live/final match data when available,
with the site's generated Open Graph image as a fallback. Like gkbot, the BFF
uses `aria2c` with the crawler request headers for HLTV pages. URL2PNG image
URLs are upgraded to HTTPS before being rendered.

Run `npm test` to execute the automated tests.

Run `npm run typecheck` to check the frontend and server without emitting JavaScript. TypeScript stores build information in `node_modules/.cache`. Use `npm run typecheck -- --force` for a full recheck after changing dependencies in place or restoring files with older timestamps.

Run `npm run check` or `make check` to execute the test suite, lint, browser automation, and production build.

Run `npm run lint` to reuse ESLint results for unchanged file contents. Run `npx eslint .` for an uncached pass, for example after updating a lint plugin in place.

## Live tooling checks

From the repository root with Node 22.22+ and dependencies installed via `npm ci`, run

```sh
npm run eval:tooling
```

The runner copies source and configuration to a temporary directory, links the installed dependencies and removes the copy at the end. It checks the following behavior.

- Vitest, TypeScript and ESLint must accept a clean input and reject a deliberately broken assertion, server type or layer import with the expected diagnostic.
- Playwright must discover the intended specs in the correct projects. An empty selection must fail. These probes use `--list` so they need no browsers.
- Strict Vite startup must refuse an occupied port. The original loopback server must still return the requested fixture and reject a missing one.

To check the browser fallback, run

```sh
npm run test:e2e:install  # once per browser version
npm run eval:browser
```

This runs the existing capture helper against `/__verify/vk-gallery/reader?view=review` on a private loopback port. It checks item 1004, mocked requests, overflow, the three measured CSS viewports and six screenshots. Open the PNGs in the reported `.verification/` directory to judge the layout. Automated capture alone leaves visual review pending. This uses a local fixture and Chromium, so live providers and native mobile browsers remain outside its scope.

## Browser automation

Run `npm run test:e2e:install` once to install the Chromium browser used by Playwright.

Run `npm run test:e2e` to execute browser automation tests. Playwright starts the Vite dev server on `http://127.0.0.1:4300/` automatically and reuses an existing server during local runs.

Run `npm run test:e2e:ui` for Playwright's interactive runner.

## Preview

Run `npm run preview` to serve the production build locally.

## Item decisions and feed scores

Card review records the existing keep/delete action, visible card time (`activeMs`)
and an item snapshot. Hidden-tab time is excluded. Buttons and A/D shortcuts use
the same recorder; scroll mode does not record viewing time. The BFF assigns:

- `keep_for_later`: keep, regardless of time.
- `delete_immediately`: delete before the configured viewing threshold (default 20 seconds).
- `delete_after_viewing`: delete at or after the threshold recorded with the decision.

Items are unique: each subject/item contributes once. Retries are deduplicated;
there is no decision history selection or replacement. Time measures exposure to
the visible card, including paused media, rather than actual video playback.

Records use a random browser-local subject ID scoped to the account. Credentials
and usernames are excluded. Item titles, text and URLs are limited to 2,048,
16,384 and 4,096 characters respectively. Visible time is also saved alongside
the existing local feed decision history for later prioritization changes.

The localStorage outbox sends bounded JSON batches to
`POST /bff/recommendation-events`, retries every 15 seconds and on reconnection,
and resumes on the next review visit. Clearing browser storage loses unsent data;
if storage is unavailable, retries are kept in memory for this visit.

The BFF appends JSONL to `data/recommendation-events.jsonl`. Configure
`RECOMMENDATION_LOG_PATH` to change the location. Docker Compose mounts a named
volume at the default data directory so records survive container replacement. Vite
proxies `/bff` to the BFF. Ingestion rejects other browser origins. Subject IDs
are self-reported, rather than authenticated identities.

Open the **Scores** navigation tab at `/scores` to see category proportions,
reviewed-item counts
and the dominant category for each feed. Search by feed name or sort by sample
count or viewed proportion; Refresh reloads the server scores. The empty state
links to card review instead of displaying estimated data.

`GET /bff/recommendation-feed-scores?subjectId=<id>` returns counts, proportions
for all three categories, the number of unique items, and the dominant category
per feed. Ties yield `category: null`; feeds without decisions have no score.
The subject ID is in the log and in the browser's
`gkfeed.recommendation-subject.v1:<username>` localStorage entry.

Export classified items or feed scores with the project's required Node version:

```bash
node scripts/export-recommendation-dataset.mjs data/recommendation-events.jsonl > items.jsonl
node scripts/export-recommendation-dataset.mjs data/recommendation-events.jsonl --feed-scores > feed-scores.jsonl
```

`RECOMMENDATION_LOG_PATH` also sets the export script's default input path.
These category proportions are available for future prioritization changes;
the current ranking weights are preserved. The reader shows the current feed's
category bar below the remaining-card count, linking to `/scores`.

### Article summaries

The article reader's Summary button generates 2–3 sentences in Russian through
[OpenRouter Chat Completions](https://openrouter.ai/docs/api/api-reference/chat/send-chat-completion-request).
Set `OPENROUTER_API_KEY` on the BFF process. The key stays on the server.
`OPENROUTER_SUMMARY_MODEL` optionally overrides the default `deepseek/deepseek-v4.1-flash-1017`.
The request uses extracted article text, capped at 60,000 characters, and summaries
are cached in server memory for 30 minutes. Failed requests can be retried.
