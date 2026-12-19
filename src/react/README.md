# React code boundaries

- `src/react/` is the browser frontend; `server/` is the BFF. The frontend communicates with the BFF over network contracts and does not import server implementation code.
- Keep decisions and data transformations pure where practical. Isolate network, storage, browser, and other I/O at the edges so the logic can be understood and tested without those integrations.
- `shared/` contains network contracts, validation, and small value rules that are genuinely used by both frontend and server. Frontend- or server-specific behavior stays on its respective side.

Code may be organized around the feature or provider it serves. These boundaries do not require a fixed matrix of technical layer directories.

## Choosing a home for new code

- Put pure rules next to the feature that uses them. Keep shared URL recognition and provider decisions in the domain.
- Let a feature coordinate related effects through its ports. For example, deleting an item updates the local snapshot only after the API confirms deletion.
- Connect React to these operations through hooks or adapters. A hook can call a single service directly when there is no shared workflow to coordinate.
- Keep network clients out of pages and visual components. Player SDKs, media cleanup, playback progress and diagnostics can stay next to the rendering code. ESLint checks these imports.
- Register application providers in `AppProviders`. Render related hooks under the same `FeatureUseCasesProvider` when testing a shared cache or queue.
