import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer as createHttpServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { createServer } from 'vite';

// Use the working tree's configs, including uncommitted changes. Inject faults only in the copy.
const root = mkdtempSync(join(tmpdir(), 'front-tooling-'));
after(() => rmSync(root, { recursive: true, force: true }));
before(() => {
  for (const path of [
    'package.json', 'vite.config.ts', 'playwright.config.ts', 'eslint.config.mjs',
    'tsconfig.json', 'tsconfig.server.json', 'tsconfig.servercheck.json',
    'dev', 'e2e', 'src', 'server', 'shared', 'index.html', 'public',
  ]) {
    cpSync(path, join(root, path), { recursive: true, filter: file => !file.endsWith('.local.json') });
  }
  // Keep the incremental TypeScript and Vite caches private to this run.
  mkdirSync(join(root, 'node_modules'));
  for (const entry of readdirSync('node_modules')) {
    if (entry.startsWith('.') && entry !== '.bin') continue;
    symlinkSync(join(process.cwd(), 'node_modules', entry), join(root, 'node_modules', entry), 'junction');
  }
});

function run(command, args, expectedExit = 0) {
  const { status, error, stdout, stderr } = spawnSync(command, args, {
    cwd: root, encoding: 'utf8', timeout: 90_000,
    env: { ...process.env, FORCE_COLOR: '0' },
  });
  if (error) throw error;
  const output = stdout + stderr;
  assert.equal(status, expectedExit, `${command} ${args.join(' ')}\n${output.slice(-2500)}`);
  return output;
}

test('Vitest runs a focused test and catches a broken assertion in that file', () => {
  const path = 'dev/proxy.tooling.test.ts';
  writeFileSync(join(root, path), `
    import { it, expect } from 'vitest';
    import { adaptSessionCookie } from './apiProxy';
    it('preserves unrelated attributes', () => {
      expect(adaptSessionCookie('theme=dark; Secure', false)).toBe('theme=dark; Secure');
    });
  `);
  assert.match(run('npm', ['test', '--', path]), /1 passed/);
  writeFileSync(join(root, path), `
    import { it, expect } from 'vitest';
    it('tooling sentinel', () => expect(1).toBe(2));
  `);
  const result = run('npm', ['test', '--', path], 1);
  assert.match(result, /tooling sentinel/);
  assert.match(result, /AssertionError/);
});

test('typecheck covers the BFF and identifies the broken contract', () => {
  // Server tests are checked only by tsconfig.servercheck.json.
  const file = join(root, 'server/tooling-probe.test.ts');
  writeFileSync(file, 'export const title: string = "ok";');
  run('npm', ['run', 'typecheck']);
  writeFileSync(file, 'export const title: string = undefined;');
  const result = run('npm', ['run', 'typecheck'], 1);
  assert.match(result, /server[/\\]tooling-probe\.test\.ts.*error TS2322/);
});

test('ESLint distinguishes an allowed domain import from a component reaching into services', () => {
  const path = 'src/react/components/ToolingProbe.tsx';
  const eslint = join(root, 'node_modules/.bin/eslint');
  writeFileSync(join(root, path), "import '../domain/feedCreator';");
  run(eslint, [path]);
  writeFileSync(join(root, path), "import '../services/apiClient';");
  const result = run(eslint, [path], 1);
  assert.match(result, /ToolingProbe\.tsx/);
  assert.match(result, /no-restricted-imports/);
});

for (const [file, projects] of [
  ['reader-fixtures', ['chromium']],
  ['responsive', ['iphone', 'ipad', 'desktop-2k']],
  ['bff-integration', ['bff-integration']],
]) {
  test(`Playwright discovers ${file} only in the intended projects`, () => {
    const path = `e2e/${file}.spec.ts`;
    const result = run('npm', ['run', 'test:e2e', '--', path, '--list', '--reporter=list']);
    const listed = [...result.matchAll(/^\s*\[([^\]]+)\] › (.+?\.spec\.ts):/gm)];
    assert.ok(listed.length > 0, result);
    assert.deepEqual(new Set(listed.map(match => match[1])), new Set(projects));
    for (const [, , spec] of listed) assert.equal(spec, `${file}.spec.ts`);
  });
}

test('the focused Chromium invocation keeps the spec out of the project list', () => {
  const result = run('npm', ['run', 'test:e2e', '--', 'e2e/reader-fixtures.spec.ts',
    '--project=chromium', '--list', '--reporter=list']);
  assert.match(result, /\[chromium\] › reader-fixtures\.spec\.ts:/);
  assert.match(result, /in 1 file/);
});

test('a responsive spec filtered out by the Chromium project cannot silently pass', () => {
  const result = run('npm', ['run', 'test:e2e', '--', 'e2e/responsive.spec.ts',
    '--project=chromium', '--list', '--reporter=list'], 1);
  assert.match(result, /No tests found/);
});

function vite(server) {
  return createServer({
    root, configFile: join(root, 'vite.config.ts'), logLevel: 'silent',
    server: { host: '127.0.0.1', hmr: false, watch: null, ...server },
    optimizeDeps: { noDiscovery: true },
  });
}

test('strict startup rejects an occupied port and leaves the original fixture server intact', async t => {
  // Vite treats port 0 as its default port. Let the OS bind a fresh one instead.
  const original = await vite({ middlewareMode: true });
  t.after(() => original.close());
  const listener = createHttpServer(original.middlewares).listen(0, '127.0.0.1');
  t.after(() => listener.close());
  await once(listener, 'listening');
  const { port } = listener.address();
  const other = await vite({ port, strictPort: true });
  t.after(() => other.close());
  await assert.rejects(other.listen(), /already in use|EADDRINUSE/);
  const base = `http://127.0.0.1:${port}/__fixtures/`;
  const fixture = await fetch(base + 'vk-gallery.json');
  assert.equal(fixture.status, 200);
  assert.deepEqual((await fixture.json()).items.map(item => item.id), [1004]);
  assert.equal((await fetch(base + 'missing-eval-fixture.json')).status, 404);
});
