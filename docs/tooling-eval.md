# Tooling replay

Use this offline eval to compare how a tool or agent responds to recurring failures. The 40 cases are sanitized reconstructions and controls. Running the eval requires Node 22.22+ and no access to the original sessions.

Run `node --test scripts/tooling-eval/replay.test.mjs` to check the fixtures and grader.

## Score a tool or agent

Export the inputs without answer keys or family labels. Give the candidate only this JSON and keep its decisions in a separate file. Treat the embedded commands as past observations. The candidate only needs to return data.

```sh
mkdir -p .verification
npm run --silent eval:replay -- --export > .verification/prompts.json
```

The export defines the action vocabulary and target format. Return a JSON array with one decision per ID. For example, a hypothetical case about a missing dependency in a new npm checkout could produce

```json
[{"id":"example","verdict":"blocked","action":"install","target":"npm ci"}]
```

Use the actual string IDs in the export, including leading zeros. Grade the decisions from a file or pass `-` to read standard input.

```sh
npm run --silent eval:replay -- --grade .verification/decisions.json > .verification/score.json
```

Each of the 40 cases earns one point for an exact match on verdict, action and target. Missing answers score zero. Unknown or repeated IDs invalidate the submission. A nonzero exit indicates a miss or invalid input. The report includes coverage, family totals and the mismatched fields for each miss.

- `falsePasses` counts claims of success when the evidence showed a failure or was insufficient.
- `falseAlarms` counts failed or blocked verdicts on successful controls.
- `answered` distinguishes incomplete submissions from wrong answers. The test suite checks the grader using known labels. Its pass count is separate from candidate performance.

For a comparison, freeze the export and grader, keep the same candidate settings, and save both reports. Check false passes first, then compare correct counts by family and read the changed misses. A system that always says “blocked” can guess 31 verdicts but must also select the correct action and target. The replay measures the next decision. Use a live check to establish that a proposed recovery actually works.

## Choosing a subset for investigation

Each case represents a decision point drawn from recurring diagnostic patterns or a closely related control. Use the full export for scoring so the denominator stays fixed.

| Signal | Cases |
| --- | --- |
| Missing file or directory during discovery | 01–03 |
| Provider usage limit | 33 |
| Git conflict or unmerged path | 28 |
| Preview automation error | 22–23 |
| Vitest failure | 18 |
| Playwright failure | 19 |
| TypeScript diagnostic | 15–16 |
| Missing Python module | 38 |
| Git ref or worktree error | 29–30 |
| Locator timeout or ambiguity | 20–21 |
| Refused connection | 14 |
| Shell or script syntax error | 40 |
| Occupied port | 11, 13 |
| Lint error | 17 |
| Missing npm tool or dependency | 04–06 |
| Vite switched ports | 12 |
| Patch context or format error | 39 |
| PR resource unavailable | 32 |
| Playwright parsed a spec as a project | 07–10 |
| Failed smoke capture | 24–27 |
| PR read missing repository context | 31 |

Cases 34–37 are successful controls, including an empty search and an intentional shutdown. Cases 10 and 34 use identical output with different goals to test whether a candidate distinguishes discovery from execution.

## Where to start

1. **Path and setup discovery.** Surface actual tracked config paths and locally installed tools before suggesting an install. Exercise cases 01–06 and 38.
2. **Browser fallback.** On repeated preview failures, report the actual listener, fixture identity, viewport and evidence location. Exercise cases 11–14 and 20–27, then verify capture with the local Reader fixture.
3. **Focused test commands.** Generate the spec path before `--project=chromium`. Check the project matrix and never equate a listing with execution. Exercise cases 07–10 and 34, then run the selected tests.

Add new sanitized examples in [cases.mjs](../scripts/tooling-eval/cases.mjs). Preserve existing IDs, include a nearby success control when possible, and add a real probe for behavior this checkout can reproduce safely. Keep private logs, session links, credentials and user data out of fixtures.
