import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { createServer as createVite } from 'vite';

const capture = '.agents/skills/verify-ui/scripts/capture.mjs';

test('local fallback produces reviewable evidence for the intended item in both modes', async t => {
  const vite = await createVite({
    server: { middlewareMode: true, hmr: false, watch: null },
    logLevel: 'error',
    cacheDir: 'node_modules/.vite-tooling-eval',
  });
  t.after(() => vite.close());
  const server = createServer((request, response) => {
    // Even a broken fixture must never reach the configured development proxies.
    if (/^\/(api|bff)\//.test(request.url)) {
      response.writeHead(503).end();
      return;
    }
    vite.middlewares(request, response);
  }).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  await mkdir('.verification', { recursive: true });
  const output = await mkdtemp(resolve('.verification/tooling-eval-'));
  t.diagnostic(`Evidence for manual review: ${output}`);
  await promisify(execFile)(process.execPath, [
    capture, '--fixture', 'vk-gallery', '--base-url', base, '--output', output,
  ], { timeout: 120_000 });

  const report = JSON.parse(await readFile(join(output, 'report.json'), 'utf8'));
  assert.equal(report.status, 'captured');
  assert.equal(report.visualReview, 'required');
  assert.equal(report.route, `${base}/__verify/vk-gallery/reader?view=review`);
  assert.deepEqual(report.viewports.map(v => v.diagnostics.viewport), [
    { width: 2560, height: 1440 }, { width: 1366, height: 768 }, { width: 390, height: 844 },
  ]);
  for (const { name, diagnostics, errors, screenshots } of report.viewports) {
    assert.deepEqual(errors, []);
    assert.deepEqual(diagnostics.fixture.itemIds, [1004]);
    assert.deepEqual(diagnostics.fixture.blockedRequests, []);
    assert.equal(diagnostics.horizontalOverflow, false);
    assert.deepEqual(screenshots, ['review', 'fullscreen'].map(mode => join(output, `${name}-${mode}.png`)));
    for (const file of screenshots) assert.ok((await stat(file)).size > 0);
  }
});
