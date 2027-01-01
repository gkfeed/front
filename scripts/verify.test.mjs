import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';

const run = (...args) => promisify(execFile)(process.execPath, ['scripts/verify.mjs', ...args], { timeout: 130_000 });

test('rejects invalid fixture paths and missing fixtures', async () => {
  await assert.rejects(run('--fixture', '../text'), /Use --fixture/);
  await assert.rejects(run('--fixture', 'nonexistent-test-fixture'), /ENOENT/);
});

test('simultaneous checks release their isolated servers', async t => {
  const origins = await Promise.all([1, 2].map(async () => {
    const { stdout } = await run('--fixture', 'vk-gallery');
    const dir = stdout.match(/^Run directory: (.+)$/m)[1];
    t.diagnostic(dir);
    const report = JSON.parse(await readFile(join(dir, 'report.json')));
    assert.equal(report.status, 'captured');
    assert.equal(report.visualReview, 'required');
    assert.equal(report.viewports.length, 3);
    for (const viewport of report.viewports) {
      assert.deepEqual(viewport.diagnostics.fixture.itemIds, [1004]);
      assert.equal(viewport.screenshots.length, 2);
    }
    await assert.rejects(fetch(report.route, { signal: AbortSignal.timeout(2000) }),
      error => error.cause?.code === 'ECONNREFUSED');
    return new URL(report.route).origin;
  }));
  assert.notEqual(origins[0], origins[1]);
});

test('capture failure propagates and releases the server', async () => {
  const error = await promisify(execFile)(process.execPath, ['scripts/verify.mjs'], {
    env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: join(process.cwd(), '.verification/missing-browser') },
    timeout: 30000,
  }).catch(reason => reason);
  assert.equal(error.code, 1);
  assert.match(error.stderr, /Capture failed/);
  const url = error.stdout.match(/Checking (http:\/\/[^ ]+)/)[1];
  await assert.rejects(fetch(url, { signal: AbortSignal.timeout(2000) }),
    reason => reason.cause?.code === 'ECONNREFUSED');
});
