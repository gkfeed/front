Use Conventional Commits.

Start new work from the latest `origin/dev` and target `dev` for all frontend pull requests.
Use `feat/`, `fix/`, `perf/`, `refactor/`, `chore/`, `docs/` or `experiment/` followed by a lowercase kebab-case description.
Rename generated task branches before publishing. See [Branch workflow](README.md#branch-workflow).
Reserve `prod` for explicit releases from `dev`.

Use `npm run doctor` for checkout, config paths, dependencies, Chromium, loopback listeners and focused test commands.
Use `npm run --silent doctor -- --json` for structured output. It works before `npm ci`.

For every pull request that changes the UI, include screenshots of the affected states in the PR description using the Catppuccin Mocha theme.
