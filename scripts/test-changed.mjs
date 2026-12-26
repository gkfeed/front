import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8' });
}

export function changedFiles(base, cwd = process.cwd()) {
  const ref = git(cwd, 'rev-parse', '--verify', '--end-of-options', base + '^{commit}').trim();
  const ancestor = git(cwd, 'merge-base', 'HEAD', ref).trim();
  // Compare the entire working tree to the fork point, including both sides of renames.
  const tracked = git(cwd, 'diff', '--no-renames', '--name-only', '-z', ancestor, '--');
  const added = git(cwd, 'ls-files', '--others', '--exclude-standard', '-z');
  return [...new Set((tracked + added).split('\0').filter(Boolean))].sort();
}

export function select(files) {
  const related = [];
  const specs = new Set();
  const node = new Set();
  let allUnit = false;
  let allBrowser = false;
  for (const file of files) {
    if (/\.md$/i.test(file)) continue;
    if (/^(package\.json|package-lock\.json|vite\.config\.ts|tsconfig.*\.json)$/.test(file)) {
      allUnit = allBrowser = true;
    } else if (file === 'playwright.config.ts' || file.startsWith('e2e/')) {
      if (file.endsWith('.spec.ts') && existsSync(file)) specs.add(file);
      else allBrowser = true;
    } else if (file.startsWith('scripts/') && file.endsWith('.mjs')) {
      const test = file.replace(/(?:\.test)?\.mjs$/, '.test.mjs');
      if (existsSync(test)) node.add(test);
    } else if (file.startsWith('.agents/skills/verify-ui/')) {
      if (existsSync('scripts/capture.test.mjs')) node.add('scripts/capture.test.mjs');
      specs.add('e2e/reader-fixtures.spec.ts');
    } else if (/^(src|shared|dev|server)\//.test(file)) {
      if (/\.tsx?$/.test(file)) {
        if (existsSync(file)) related.push(file);
        else allUnit = true; // Removed modules no longer appear in Vitest's dependency graph.
      }
      if (/\.test\.tsx?$/.test(file)) continue;
      if (/^(src\/dev\/|dev\/reader)/.test(file)) specs.add('e2e/reader-fixtures.spec.ts');
      if (file === 'dev/apiProxy.ts') specs.add('e2e/dev-session-proxy.spec.ts');
      if (file.startsWith('server/')) specs.add('e2e/bff-integration.spec.ts');
      if (/^src\/(styles|react\/(components|pages)\/)/.test(file)) {
        specs.add('e2e/responsive.spec.ts');
        if (/reader|feeditem|preview/i.test(file)) specs.add('e2e/reader.spec.ts');
        if (/feedcreator|createfeed/i.test(file)) specs.add('e2e/create-feed.spec.ts');
        for (const feature of ['login', 'inbox', 'tiktok', 'reddit', 'liveball', 'gog']) {
          if (file.toLowerCase().includes(feature)) specs.add(`e2e/${feature}.spec.ts`);
        }
      }
      if (/^src\/(App|main)\.tsx$/.test(file)) allBrowser = true;
    }
  }
  return { allUnit, related, node: [...node], browser: allBrowser ? ['e2e/'] : [...specs] };
}

async function unitTests(plan) {
  if (!plan.allUnit && !plan.related.length) return [];
  const { createVitest } = await import('vitest/node');
  const vitest = await createVitest('test', { watch: false, related: plan.allUnit ? undefined : plan.related });
  try {
    const specs = await vitest.getRelevantTestSpecifications();
    return specs.map(spec => relative(process.cwd(), spec.moduleId)).sort();
  } finally {
    await vitest.close();
  }
}

function run(args) {
  const result = spawnSync(process.execPath, args, {
    stdio: 'inherit', env: { ...process.env, FRONT_CHANGED_TESTS: '1' },
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exitCode = result.status ?? 1;
}

async function main() {
  const { values, positionals } = parseArgs({
    options: { base: { type: 'string' }, list: { type: 'boolean' } }, allowPositionals: true,
  });
  if (positionals.length && values.base) throw new Error('Choose either --base <ref> or explicit paths.');
  const files = positionals.length ? positionals.map(path => {
    const file = relative(process.cwd(), resolve(path));
    if (file.startsWith('../') || !statSync(file, { throwIfNoEntry: false })?.isFile()) throw new Error(`Unknown project path: ${path}`);
    return file;
  }) : changedFiles(values.base ?? 'origin/dev');
  const plan = select(files);
  const unit = await unitTests(plan);
  if (!unit.length && !plan.browser.length && !plan.node.length) {
    throw new Error(files.length ? 'No matching tests. Check coverage or run npm run check.' : 'No changed files.');
  }

  console.log(values.list ? 'Discovery only. No tests executed.' : 'Running selected tests.');
  for (const file of [...unit, ...plan.node]) console.log(file);
  if (!values.list && unit.length) run(['node_modules/vitest/vitest.mjs', 'run', ...unit]);
  if (!values.list && plan.node.length) run(['--test', ...plan.node]);
  if (plan.browser.length) {
    // Playwright filters are regexes. Its own testMatch/testIgnore decide which projects run.
    const filters = plan.browser.map(path => path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    run(['node_modules/@playwright/test/cli.js', 'test', ...filters,
      ...(values.list ? ['--list'] : []), '--reporter=list']);
  }
}

if (import.meta.main) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
