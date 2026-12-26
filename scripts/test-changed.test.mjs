import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { changedFiles, select } from './test-changed.mjs';

test('includes committed, staged, unstaged and untracked paths since the fork point', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'changed-tests-'));
  t.after(() => rmSync(cwd, { force: true, recursive: true }));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.org',
    '-c', 'commit.gpgsign=false', ...args], { cwd });
  git('init', '-q', '-b', 'dev');
  writeFileSync(join(cwd, 'existing'), 'before');
  git('add', '.');
  git('commit', '-qm', 'test: set up base');
  git('switch', '-qc', 'feature');
  writeFileSync(join(cwd, 'committed'), 'feature');
  git('add', '.');
  git('commit', '-qm', 'test: change feature');
  git('switch', '-q', 'dev');
  writeFileSync(join(cwd, 'upstream'), 'upstream');
  git('add', '.');
  git('commit', '-qm', 'test: advance base');
  git('switch', '-q', 'feature');
  writeFileSync(join(cwd, 'staged'), 'staged');
  git('add', 'staged');
  writeFileSync(join(cwd, 'existing'), 'after');
  writeFileSync(join(cwd, 'new file'), 'untracked');
  assert.deepEqual(changedFiles('dev', cwd), ['committed', 'existing', 'new file', 'staged']);
});

test('deduplicates browser coverage and broadens for helpers and deleted modules', () => {
  const plan = select(['src/styles/reader.css', 'src/styles/reader-fullscreen-button.css',
    'dev/reader-fixtures/image.json', 'server/deleted-module.ts']);
  assert.deepEqual(plan.browser, ['e2e/responsive.spec.ts', 'e2e/reader.spec.ts',
    'e2e/reader-fixtures.spec.ts', 'e2e/bff-integration.spec.ts']);
  assert.equal(plan.allUnit, true);
  assert.deepEqual(select(['e2e/mockSession.ts']).browser, ['e2e/']);
  assert.deepEqual(select(['scripts/test-changed.mjs']).node, ['scripts/test-changed.test.mjs']);
});

const list = (...files) => spawnSync(process.execPath, ['scripts/test-changed.mjs', '--list', ...files], { encoding: 'utf8' });

test('discovery follows real Vitest imports and the Playwright project matrix', () => {
  const result = list('dev/apiProxy.ts', 'e2e/responsive.spec.ts', 'e2e/bff-integration.spec.ts');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Discovery only/);
  assert.match(result.stdout, /dev\/apiProxy.test.ts/);
  for (const project of ['chromium', 'iphone', 'ipad', 'desktop-2k', 'bff-integration']) {
    assert.ok(result.stdout.includes(`[${project}]`), result.stdout);
  }
  assert.doesNotMatch(result.stdout, /reader\.spec\.ts/);
});

test('a change with no matching tests cannot pass silently', () => {
  const result = list('README.md');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /No matching tests/);
});
