# Browser session rollout

On November 30, 2026 Oracle switched the API to `b7668ca` on `v1`. Its
production Compose configuration includes the PostgreSQL network, the public
HTTPS Origin and WebAuthn RP, and the existing cursor key. The previous image
and Compose configuration were saved for rollback.

Before the deployment, the read-only database check confirmed migration
`20261012101552`, all five `browser_sessions` columns, indexes and constraints,
and SELECT, INSERT, UPDATE and DELETE privileges for the effective API role.
[Infra migration](https://github.com/gkfeed/infra/pull/2) ·
[API session implementation](https://github.com/gkfeed/api/pull/7)

The public proxy sends `/api/` to the Go API. The new deployment exposes all
five browser-session routes in Swagger. `GET /api/v2/me`, feeds and items
return 401 without a session. The login endpoint rejects a foreign Origin,
and passkey begin on the public HTTPS origin returns RP ID
`feed.gws.freemyip.com`.

## Frontend transition

The frontend uses same-origin API paths and sends no Basic Auth headers.
On startup it removes the old `gkfeed.credentials` key, then checks `/me`.
A valid cookie restores the account. Otherwise the user signs in again.
Password entry stays in the login form and the in-flight request. Passkey
sign-in uses the browser WebAuthn API. Logout calls
`DELETE /api/v2/sessions/current` and switches to the sign-in form after
the server confirms it.

The Vite proxy preserves Origin and removes only `Secure` from
`gkfeed.session` on local HTTP. The hosted API must allow the exact origin
used for password sign-in. Production passkeys remain scoped to the production
HTTPS origin. A local passkey test uses a matching test RP.

## Verification

The browser tests check password sign-in, legacy key deletion, protected feed
and item requests, reload, logout, and separate browser cookie stores against
a fixture API. A virtual Chromium authenticator generates a real WebAuthn
assertion for a local RP. Separate dev-proxy tests verify cookie attributes,
expiry and clearing, and preservation of Origin.

Production login with an authorized account is still needed to verify real
cookie issuance, protected requests, logout scope and passkey completion. Run
that check on the canonical HTTPS origin. Before the frontend production
release, also verify password sign-in through the local dev proxy and confirm
that the cookie survives a reload. The frontend release is a separate step.
