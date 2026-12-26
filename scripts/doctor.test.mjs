import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { listener } from './doctor.mjs';

test('reports a busy port without stopping the listener', async t => {
  const server = createServer(socket => socket.end()).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const { port } = server.address();
  assert.equal(await listener(port), 'listening');
  assert.equal(server.listening, true);
});

test('a checkout without node_modules gets a usable JSON diagnosis', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'front-doctor-'));
  t.after(() => rmSync(cwd, { force: true, recursive: true }));
  for (const path of ['package.json', 'vite.config.ts']) copyFileSync(path, join(cwd, path));
  copyFileSync('scripts/doctor.mjs', join(cwd, 'doctor.mjs'));
  assert.throws(() => execFileSync(process.execPath, ['doctor.mjs', '--json'], { cwd }), error => {
    const result = JSON.parse(error.stdout);
    assert.deepEqual(result.configs, ['vite.config.ts']);
    assert.ok(result.missing.includes('@playwright/test'));
    assert.ok(result.missingBins.includes('vitest'));
    assert.ok(result.issues.some(issue => issue.includes('npm ci')));
    return error.status === 1;
  });
});
