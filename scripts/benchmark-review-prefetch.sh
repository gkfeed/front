#!/usr/bin/env bash
set -euo pipefail
root=$(git rev-parse --show-toplevel)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
baseline=${1:-78053f9}
window=${2:-6202095}
mkdir -p "$root/test-results"
scenario=${BENCH_SCENARIO:-decisions}
reading=${BENCH_READ_MS:-750}
api_first=${BENCH_API_FIRST_MS:-250}
api_next=${BENCH_API_NEXT_MS:-900}
providers=${BENCH_PROVIDER_MS:-120,350,700}
seed=${BENCH_SEED:-1}
api_delete=${BENCH_API_DELETE_MS:-250}
total=${BENCH_ITEMS:-1200}
mode=${BENCH_MODE:-cached}
decisions=${BENCH_DECISIONS:-12}
label="$scenario-$mode-$total-$decisions-$reading-$api_first-$api_next-$api_delete-${providers//,/-}-seed$seed"
for variant in baseline window current; do
  dir="$tmp/$variant"
  mkdir -p "$dir"
  if [[ "$variant" == current ]]; then
    cp -a "$root/src" "$root/shared" "$dir/"
  else
    revision=$baseline
    [[ "$variant" == window ]] && revision=$window
    git -C "$root" archive "$revision" src shared | tar -x -C "$dir"
  fi
  # Earlier revisions published every progress update directly.
  progress="$dir/src/react/features/feeds/snapshotProgress.ts"
  if [[ ! -f "$progress" ]]; then
    mkdir -p "$(dirname "$progress")"
    echo 'export const createSnapshotProgress = (observe) => ({ observe, flush() {} });' > "$progress"
  fi
  mkdir -p "$dir/scripts"
  cp "$root/scripts/benchmark-review-prefetch.tsx" "$dir/scripts/"
  ln -s "$root/node_modules" "$dir/node_modules"
  cp "$root/package.json" "$dir/package.json"
  node --input-type=module - "$dir" <<'NODE'
import { rolldown } from 'rolldown';
const dir = process.argv[2];
const build = await rolldown({
  input: `${dir}/scripts/benchmark-review-prefetch.tsx`,
  platform: 'node',
  external: (id) => !id.startsWith('.') && !id.startsWith('/') ,
  transform: { jsx: 'react-jsx', define: { 'import.meta.env': '{"DEV":false,"PROD":true}' } },
});
await build.write({ file: `${dir}/benchmark.mjs`, format: 'esm' });
await build.close();
NODE
  node "$dir/benchmark.mjs" > "$root/test-results/prefetch-$label-$variant.json"
done
node - "$root/test-results" "$label" <<'NODE'
const fs = require('node:fs');
const path = require('node:path');
const results = [];
for (const variant of ['baseline', 'window', 'current']) {
  const r = JSON.parse(fs.readFileSync(path.join(process.argv[2], `prefetch-${process.argv[3]}-${variant}.json`)));
  results.push(r);
  console.log(JSON.stringify({ scenario: r.scenario, variant, waitForCardMs: r.waitForCardMs, reviewElapsedMs: r.reviewElapsedMs, minLoaded: r.minLoaded, maxLoaded: r.maxLoaded, minQueue: r.minQueue, maxQueue: r.maxQueue, openedIds: r.openedIds, uniqueOpened: r.uniqueOpened, changedNext: r.changedNext, priorityReorders: r.priorityReorders, priorityChangedFollowing: r.priorityChangedFollowing, firstPreviewWaitMs: r.firstPreviewWaitMs, totalTransitionMs: r.totalTransitionMs, maxTransitionMs: r.maxTransitionMs, totalPreviewWaitMs: r.totalPreviewWaitMs, waitsMs: r.waitsMs, states: r.states, providerStarts: r.providerStarts, providerAborts: r.providerAborts, cleanupAborts: r.cleanupAborts }));
}
console.log(JSON.stringify({ comparable: results.every((r) => JSON.stringify(r.openedIds) === JSON.stringify(results[0].openedIds)
  && JSON.stringify(r.decisions.map(({ itemId, action }) => [itemId, action])) === JSON.stringify(results[0].decisions.map(({ itemId, action }) => [itemId, action]))) }));
NODE
